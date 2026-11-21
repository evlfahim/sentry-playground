import { describe, it, expect } from 'vitest';
import {
  BRIDGE_COMMANDS,
  BRIDGE_REQUEST_TYPES,
  BridgeError,
  executeRequest,
  formatRegexAnalysis,
  handleBridgeRequest,
  isBridgeRequestType,
  runBridgeCommand,
  validateRequest,
} from './bridge';

describe('bridge command registry', () => {
  it('has a unique command ID for every request type', () => {
    const ids = BRIDGE_REQUEST_TYPES.map((t) => BRIDGE_COMMANDS[t]);
    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id.startsWith('sentry-playground.bridge.')).toBe(true);
    }
  });

  it('recognises request types', () => {
    expect(isBridgeRequestType('regex-execute')).toBe(true);
    expect(isBridgeRequestType('nope')).toBe(false);
    expect(isBridgeRequestType(42)).toBe(false);
  });
});

describe('validateRequest', () => {
  it('rejects non-objects and unknown types', () => {
    expect(() => validateRequest(null)).toThrow(BridgeError);
    expect(() => validateRequest('regex-execute')).toThrow(/must be an object/);
    expect(() => validateRequest({ type: 'eval' })).toThrow(/Unknown request type/);
  });

  it('requires string fields', () => {
    expect(() => validateRequest({ type: 'regex-execute', input: 'a' })).toThrow(/"pattern"/);
    expect(() => validateRequest({ type: 'regex-analyze', pattern: 1 })).toThrow(/"pattern"/);
    expect(() => validateRequest({ type: 'json-parse' })).toThrow(/"input"/);
    expect(() => validateRequest({ type: 'jq-query', json: {} })).toThrow(/"jqExpr"/);
  });

  it('requires the json key for query and convert requests', () => {
    expect(() => validateRequest({ type: 'jsonpath-query', path: '$' })).toThrow(/"json" is required/);
    expect(() => validateRequest({ type: 'ts-convert' })).toThrow(/"json" is required/);
    // null is a valid JSON value
    expect(validateRequest({ type: 'ts-convert', json: null })).toEqual({
      type: 'ts-convert',
      json: null,
      options: undefined,
    });
  });

  it('validates regex options', () => {
    expect(() =>
      validateRequest({ type: 'regex-execute', input: 'a', pattern: 'a', options: { maxSteps: -1 } }),
    ).toThrow(/maxSteps/);
    expect(() =>
      validateRequest({ type: 'regex-execute', input: 'a', pattern: 'a', options: { global: 'yes' } }),
    ).toThrow(/global/);
    expect(() =>
      validateRequest({ type: 'regex-execute', input: 'a', pattern: 'a', options: [] }),
    ).toThrow(/"options" must be an object/);
  });

  it('validates indent for json-stringify', () => {
    expect(() => validateRequest({ type: 'json-stringify', json: {}, indent: true })).toThrow(/indent/);
    expect(validateRequest({ type: 'json-stringify', json: {}, indent: '\t' })).toEqual({
      type: 'json-stringify',
      json: {},
      indent: '\t',
    });
  });
});

describe('executeRequest', () => {
  it('executes regexes via core', async () => {
    const result = await executeRequest({ type: 'regex-execute', input: 'a1b22', pattern: '\\d+' });
    expect(result).toMatchObject({ valid: true });
    expect((result as { matches: { value: string }[] }).matches.map((m) => m.value)).toEqual(['1', '22']);
  });

  it('applies the regexMaxSteps setting when no maxSteps is given', async () => {
    const input = 'a'.repeat(50);
    const limited = (await executeRequest(
      { type: 'regex-execute', input, pattern: 'a' },
      { regexMaxSteps: 5 },
    )) as { error?: string };
    expect(limited.error).toMatch(/step limit \(5\)/);

    const overridden = (await executeRequest(
      { type: 'regex-execute', input, pattern: 'a', options: { maxSteps: 1000 } },
      { regexMaxSteps: 5 },
    )) as { error?: string; matches: unknown[] };
    expect(overridden.error).toBeUndefined();
    expect(overridden.matches).toHaveLength(50);
  });

  it('rejects ReDoS-prone patterns through core', async () => {
    const result = (await executeRequest({
      type: 'regex-execute',
      input: 'aaaa',
      pattern: '(a+)+',
    })) as { error?: string; matches: unknown[] };
    expect(result.error).toMatch(/ReDoS/);
    expect(result.matches).toEqual([]);
  });

  it('runs JSONPath and jq queries', async () => {
    const json = { store: { book: [{ title: 'A' }, { title: 'B' }] } };
    const jp = (await executeRequest({
      type: 'jsonpath-query',
      json,
      path: '$.store.book[*].title',
    })) as { values: unknown[] };
    expect(jp.values).toEqual(['A', 'B']);

    const jq = (await executeRequest({
      type: 'jq-query',
      json,
      jqExpr: '.store.book[0].title',
    })) as { values: unknown[] };
    expect(jq.values).toEqual(['A']);
  });

  it('parses and stringifies JSON', async () => {
    const parsed = (await executeRequest({ type: 'json-parse', input: '{"a":1}' })) as {
      valid: boolean;
      value: unknown;
    };
    expect(parsed.valid).toBe(true);
    expect(parsed.value).toEqual({ a: 1 });

    const text = await executeRequest({ type: 'json-stringify', json: { a: 1 }, indent: 0 });
    expect(text).toBe('{"a":1}');
  });

  it('converts JSON to TypeScript', async () => {
    const primitive = (await executeRequest({ type: 'ts-convert', json: 5 })) as { code?: string };
    expect(primitive.code).toBe('export type Root = number;\n');

    const obj = (await executeRequest({
      type: 'ts-convert',
      json: { id: 1, name: 'x' },
      options: { name: 'User' },
    })) as { valid: boolean; code?: string };
    expect(obj.valid).toBe(true);
    expect(obj.code).toContain('User');
    expect(obj.code).toContain('id: number');
    expect(obj.code).toContain('name: string');
  });
});

describe('handleBridgeRequest', () => {
  it('wraps results and echoes the id', async () => {
    const res = await handleBridgeRequest({ id: 7, type: 'regex-analyze', pattern: '^a$' });
    expect(res.id).toBe(7);
    expect(res.type).toBe('regex-analyze');
    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({ valid: true });
  });

  it('never throws on invalid input', async () => {
    const res = await handleBridgeRequest({ id: 'x', type: 'regex-execute', pattern: 'a' });
    expect(res).toEqual({
      id: 'x',
      type: 'regex-execute',
      success: false,
      error: '"input" must be a string.',
    });

    const bad = await handleBridgeRequest(undefined);
    expect(bad.success).toBe(false);
    expect(bad.type).toBe('unknown');
    expect(bad.id).toBeUndefined();
  });

  it('reports core-level failures as successful bridge calls with core errors', async () => {
    const res = await handleBridgeRequest({ type: 'json-parse', input: '{bad' });
    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({ valid: false });
  });
});

describe('runBridgeCommand', () => {
  it('returns the raw core result', async () => {
    const result = await runBridgeCommand('regex-execute', { input: 'xyz', pattern: 'y' });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]).toMatchObject({ value: 'y', index: 1 });
  });

  it('ignores a type smuggled in the args', async () => {
    const result = await runBridgeCommand('json-parse', { type: 'ts-convert', input: '[1]' });
    expect(result.valid).toBe(true);
    expect(result.value).toEqual([1]);
  });

  it('rejects when args are missing or invalid', async () => {
    await expect(runBridgeCommand('regex-analyze', undefined)).rejects.toThrow(
      /sentry-playground\.bridge\.analyzeRegex expects a single object argument/,
    );
    await expect(runBridgeCommand('regex-analyze', {})).rejects.toBeInstanceOf(BridgeError);
  });
});

describe('formatRegexAnalysis', () => {
  it('lists components for a valid pattern', async () => {
    const analysis = await runBridgeCommand('regex-analyze', { pattern: '^\\d+$' });
    const text = formatRegexAnalysis(analysis);
    expect(text).toContain('Components:');
    expect(text).toContain('^');
    expect(text.split('\n').length).toBeGreaterThan(3);
  });

  it('reports invalid patterns', async () => {
    const analysis = await runBridgeCommand('regex-analyze', { pattern: '(' });
    expect(formatRegexAnalysis(analysis)).toMatch(/^Invalid regex:/);
  });
});
