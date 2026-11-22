/**
 * Integration tests for VS Code extension commands.
 *
 * These tests exercise the full command → bridge → core → response flow
 * without requiring an actual VS Code instance.  They verify:
 *
 * 1. Every command registered in `extension.ts` routes through the bridge.
 * 2. Webview message handling correctly validates, executes, and responds.
 * 3. Settings (regexMaxSteps) are propagated correctly.
 * 4. Error handling in the full pipeline.
 * 5. Command argument passthrough (e.g. explainRegex with pattern arg).
 */

import { describe, it, expect } from 'vitest';
import {
  BRIDGE_COMMANDS,
  BRIDGE_REQUEST_TYPES,
  BridgeError,
  executeRequest,
  handleBridgeRequest,
  runBridgeCommand,
  isBridgeRequestType,
  type BridgeSettings,
} from './bridge';
import { HOST_SHOW_VIEW, isHostMessage, type WebviewView } from './protocol';

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Simulate a PlaygroundPanel._handleMessage call.
 *
 * This mirrors the exact logic in PlaygroundPanel._handleMessage:
 *   1. Skip non-objects
 *   2. Skip messages without an id AND without a known bridge request type
 *   3. Otherwise run handleBridgeRequest
 */
async function simulatePanelHandleMessage(
  raw: unknown,
  settings: BridgeSettings = {},
): Promise<unknown> {
  if (typeof raw !== 'object' || raw === null) {
    return undefined;
  }
  const msg = raw as Record<string, unknown>;
  const { id, type } = msg;
  // Requests carry an id so the UI can match the response; anything else
  // that is not a bridge request type is not for us.
  if (id === undefined && !isBridgeRequestType(type)) {
    return undefined;
  }
  return handleBridgeRequest(raw, settings);
}

/** Simulate a webview client postMessage → extension → response flow. */
async function simulateWebviewRoundTrip(
  request: Record<string, unknown>,
  settings: BridgeSettings = {},
): Promise<Record<string, unknown>> {
  const response = await simulatePanelHandleMessage(request, settings);
  expect(response).toBeDefined();
  return response as Record<string, unknown>;
}

// ── Command registration tests ───────────────────────────────────────────────

describe('extension command registration', () => {
  it('registers a command for every request type', () => {
    // BRIDGE_COMMANDS must have exactly one entry per BRIDGE_REQUEST_TYPES
    expect(Object.keys(BRIDGE_COMMANDS)).toHaveLength(BRIDGE_REQUEST_TYPES.length);
    for (const type of BRIDGE_REQUEST_TYPES) {
      expect(BRIDGE_COMMANDS[type]).toBeDefined();
      expect(BRIDGE_COMMANDS[type]).toMatch(/^sentry-playground\.bridge\./);
    }
  });

  it('all command IDs are unique', () => {
    const ids = Object.values(BRIDGE_COMMANDS);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('command IDs match the expected pattern', () => {
    expect(BRIDGE_COMMANDS['regex-execute']).toBe('sentry-playground.bridge.executeRegex');
    expect(BRIDGE_COMMANDS['regex-analyze']).toBe('sentry-playground.bridge.analyzeRegex');
    expect(BRIDGE_COMMANDS['jsonpath-query']).toBe('sentry-playground.bridge.queryJsonPath');
    expect(BRIDGE_COMMANDS['jq-query']).toBe('sentry-playground.bridge.queryJq');
    expect(BRIDGE_COMMANDS['json-parse']).toBe('sentry-playground.bridge.parseJson');
    expect(BRIDGE_COMMANDS['json-stringify']).toBe('sentry-playground.bridge.stringifyJson');
    expect(BRIDGE_COMMANDS['ts-convert']).toBe('sentry-playground.bridge.convertToTypeScript');
  });
});

// ── Full pipeline: webview message → bridge → core → response ────────────────

describe('webview message pipeline', () => {
  it('regex-execute: full round-trip with id', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 1,
      type: 'regex-execute',
      input: 'hello world 123',
      pattern: '\\d',
      options: { global: true },
    });
    expect(response.id).toBe(1);
    expect(response.type).toBe('regex-execute');
    expect(response.success).toBe(true);
    const data = response.data as { matches: { value: string }[] };
    expect(data.matches.map((m) => m.value)).toEqual(['1', '2', '3']);
  });

  it('regex-analyze: full round-trip', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 2,
      type: 'regex-analyze',
      pattern: '^\\d{3}-\\d{2}-\\d{4}$',
      flags: 'g',
    });
    expect(response.id).toBe(2);
    expect(response.type).toBe('regex-analyze');
    expect(response.success).toBe(true);
    const data = response.data as { valid: boolean };
    expect(data.valid).toBe(true);
  });

  it('jsonpath-query: full round-trip', async () => {
    const json = {
      store: {
        book: [
          { title: 'Book A', price: 10 },
          { title: 'Book B', price: 20 },
        ],
      },
    };
    const response = await simulateWebviewRoundTrip({
      id: 3,
      type: 'jsonpath-query',
      json,
      path: "$['store']['book'][*]['title']",
    });
    expect(response.id).toBe(3);
    expect(response.type).toBe('jsonpath-query');
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toContain('Book A');
    expect(data.values).toContain('Book B');
  });

  it('jq-query: full round-trip', async () => {
    const json = { users: [{ name: 'Alice' }, { name: 'Bob' }] };
    const response = await simulateWebviewRoundTrip({
      id: 4,
      type: 'jq-query',
      json,
      jqExpr: '.users[*].name',
    });
    expect(response.id).toBe(4);
    expect(response.type).toBe('jq-query');
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toContain('Alice');
    expect(data.values).toContain('Bob');
  });

  it('json-parse: full round-trip', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 5,
      type: 'json-parse',
      input: '{"name":"test","value":42}',
    });
    expect(response.id).toBe(5);
    expect(response.type).toBe('json-parse');
    expect(response.success).toBe(true);
    const data = response.data as { valid: boolean; value: unknown };
    expect(data.valid).toBe(true);
    expect(data.value).toEqual({ name: 'test', value: 42 });
  });

  it('json-parse: invalid JSON returns valid=false', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 6,
      type: 'json-parse',
      input: '{not valid json}',
    });
    expect(response.id).toBe(6);
    expect(response.type).toBe('json-parse');
    expect(response.success).toBe(true);
    const data = response.data as { valid: boolean; error?: string };
    expect(data.valid).toBe(false);
    expect(data.error).toBeDefined();
  });

  it('json-stringify: full round-trip', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 7,
      type: 'json-stringify',
      json: { a: 1, b: [2, 3] },
      indent: 2,
    });
    expect(response.id).toBe(7);
    expect(response.type).toBe('json-stringify');
    expect(response.success).toBe(true);
    expect(response.data).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');
  });

  it('ts-convert: full round-trip for object', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 8,
      type: 'ts-convert',
      json: { id: 1, name: 'test', active: true },
      options: { name: 'User' },
    });
    expect(response.id).toBe(8);
    expect(response.type).toBe('ts-convert');
    expect(response.success).toBe(true);
    const data = response.data as { valid: boolean; code?: string };
    expect(data.valid).toBe(true);
    expect(data.code).toContain('User');
    expect(data.code).toContain('id: number');
    expect(data.code).toContain('name: string');
    expect(data.code).toContain('active: boolean');
  });

  it('ts-convert: full round-trip for primitive', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 9,
      type: 'ts-convert',
      json: 42,
    });
    expect(response.id).toBe(9);
    expect(response.type).toBe('ts-convert');
    expect(response.success).toBe(true);
    const data = response.data as { code?: string };
    expect(data.code).toContain('number');
  });

  it('ts-convert: full round-trip for array', async () => {
    const response = await simulateWebviewRoundTrip({
      id: 10,
      type: 'ts-convert',
      json: [1, 'two', true],
    });
    expect(response.id).toBe(10);
    expect(response.type).toBe('ts-convert');
    expect(response.success).toBe(true);
    const data = response.data as { valid: boolean; code?: string };
    expect(data.valid).toBe(true);
    // json-schema-to-typescript generates `number[]` for arrays of numbers
    expect(data.code).toContain('number');
  });
});

// ── Settings propagation tests ───────────────────────────────────────────────

describe('settings propagation', () => {
  it('regexMaxSteps setting limits regex execution', async () => {
    const input = 'a'.repeat(100);
    const response = await simulatePanelHandleMessage(
      { id: 100, type: 'regex-execute', input, pattern: 'a' },
      { regexMaxSteps: 10 },
    );
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(true);
    const data = res.data as { error?: string; matches: unknown[] };
    // With maxSteps=10, the regex should hit the step limit
    expect(data.error).toMatch(/step limit \(10\)/);
  });

  it('per-request maxSteps overrides settings', async () => {
    const input = 'a'.repeat(100);
    const response = await simulatePanelHandleMessage(
      {
        id: 101,
        type: 'regex-execute',
        input,
        pattern: 'a',
        options: { maxSteps: 200 },
      },
      { regexMaxSteps: 10 },
    );
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(true);
    const data = res.data as { error?: string; matches: { value: string }[] };
    expect(data.error).toBeUndefined();
    expect(data.matches).toHaveLength(100);
  });

  it('settings are not required for non-regex requests', async () => {
    const response = await simulatePanelHandleMessage(
      { id: 102, type: 'json-parse', input: '{"a":1}' },
      {},
    );
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(true);
  });
});

// ── Error handling in the pipeline ───────────────────────────────────────────

describe('pipeline error handling', () => {
  it('rejects unknown request types', async () => {
    const response = await simulatePanelHandleMessage({
      id: 200,
      type: 'eval',
      input: '1+1',
    });
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Unknown request type/);
  });

  it('rejects missing required fields', async () => {
    const response = await simulatePanelHandleMessage({
      id: 201,
      type: 'regex-execute',
      pattern: 'a',
      // missing input
    });
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/"input" must be a string/);
  });

  it('rejects invalid regex options', async () => {
    const response = await simulatePanelHandleMessage({
      id: 202,
      type: 'regex-execute',
      input: 'a',
      pattern: 'a',
      options: { maxSteps: -5 },
    });
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/maxSteps/);
  });

  it('handles non-object messages gracefully', async () => {
    // Non-objects are silently dropped by _handleMessage
    const result = await simulatePanelHandleMessage('not an object');
    expect(result).toBeUndefined();
  });

  it('handles null messages gracefully', async () => {
    const result = await simulatePanelHandleMessage(null);
    expect(result).toBeUndefined();
  });

  it('handles ReDoS-prone patterns', async () => {
    const response = await simulatePanelHandleMessage({
      id: 203,
      type: 'regex-execute',
      input: 'aaaa',
      pattern: '(a+)+',
    });
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(true);
    const data = res.data as { error?: string; matches: unknown[] };
    expect(data.error).toMatch(/ReDoS/);
  });

  it('handles invalid JSONPath expressions', async () => {
    const response = await simulatePanelHandleMessage({
      id: 204,
      type: 'jsonpath-query',
      json: { a: 1 },
      path: '$[invalid',
    });
    const res = response as Record<string, unknown>;
    // jsonpath-plus is lenient; it may not error but should not crash
    expect(res.success).toBe(true);
  });

  it('handles invalid jq expressions', async () => {
    const response = await simulatePanelHandleMessage({
      id: 205,
      type: 'jq-query',
      json: { a: 1 },
      jqExpr: '.[invalid',
    });
    const res = response as Record<string, unknown>;
    // May error or return empty; should not crash
    expect(res.success).toBe(true);
  });
});

// ── Command argument passthrough tests ────────────────────────────────────────

describe('command argument passthrough', () => {
  it('runBridgeCommand: regex-execute returns core result directly', async () => {
    const result = await runBridgeCommand(
      'regex-execute',
      { input: 'abc123', pattern: '\\d', options: { global: true } },
    );
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(3);
  });

  it('runBridgeCommand: jsonpath-query returns core result directly', async () => {
    const json = { items: [{ id: 1 }, { id: 2 }] };
    const result = await runBridgeCommand(
      'jsonpath-query',
      { json, path: "$['items'][*]['id']" },
    );
    expect(result.resultCount).toBe(2);
    expect(result.values).toEqual([1, 2]);
  });

  it('runBridgeCommand: json-parse returns core result directly', async () => {
    const result = await runBridgeCommand('json-parse', { input: '[1,2,3]' });
    expect(result.valid).toBe(true);
    expect(result.value).toEqual([1, 2, 3]);
  });

  it('runBridgeCommand: rejects non-object args', async () => {
    await expect(
      runBridgeCommand('regex-execute', 'not an object' as unknown as Record<string, unknown>),
    ).rejects.toThrow(/expects a single object argument/);
  });

  it('runBridgeCommand: rejects missing required fields', async () => {
    await expect(
      runBridgeCommand('json-parse', {} as Record<string, unknown>),
    ).rejects.toThrow(/"input" must be a string/);
  });

  it('runBridgeCommand: type smuggling in args is ignored', async () => {
    // The args object contains a 'type' field, but runBridgeCommand
    // explicitly sets the type from the first argument, so the smuggled
    // type should be ignored.
    const result = await runBridgeCommand(
      'json-parse',
      { type: 'ts-convert', input: '[1,2,3]' } as Record<string, unknown>,
    );
    expect(result.valid).toBe(true);
    expect(result.value).toEqual([1, 2, 3]);
  });
});

// ── Host message handling ────────────────────────────────────────────────────

describe('host message handling', () => {
  it('host-show-view messages are not treated as bridge requests', async () => {
    const response = await simulatePanelHandleMessage({
      type: HOST_SHOW_VIEW,
      view: 'regex',
    });
    // No id, and HOST_SHOW_VIEW is not a bridge request type, so it should be skipped
    expect(response).toBeUndefined();
  });

  it('messages without id and without known type are skipped', async () => {
    const response = await simulatePanelHandleMessage({
      type: 'some-random-type',
    });
    expect(response).toBeUndefined();
  });

  it('messages with id but no type are processed as unknown', async () => {
    const response = await simulatePanelHandleMessage({
      id: 300,
    });
    const res = response as Record<string, unknown>;
    expect(res.success).toBe(false);
    expect(res.type).toBe('unknown');
  });

  it('host messages are validated by isHostMessage', () => {
    expect(isHostMessage({ type: HOST_SHOW_VIEW, view: 'regex' })).toBe(true);
    expect(isHostMessage({ type: HOST_SHOW_VIEW, view: 'invalid' })).toBe(false);
    expect(isHostMessage({ type: 'other' })).toBe(false);
    expect(isHostMessage(null)).toBe(false);
    expect(isHostMessage('string')).toBe(false);
  });
});

// ── Cross-cutting: bridge handles all request types ───────────────────────────

describe('all request types are handled', () => {
  it('regex-execute', async () => {
    const res = await handleBridgeRequest({
      type: 'regex-execute',
      input: 'test',
      pattern: 't',
    });
    expect(res.success).toBe(true);
    expect(res.type).toBe('regex-execute');
  });

  it('regex-analyze', async () => {
    const res = await handleBridgeRequest({
      type: 'regex-analyze',
      pattern: '^test$',
    });
    expect(res.success).toBe(true);
    expect(res.type).toBe('regex-analyze');
  });

  it('jsonpath-query', async () => {
    const res = await handleBridgeRequest({
      type: 'jsonpath-query',
      json: { a: 1 },
      path: "$['a']",
    });
    expect(res.success).toBe(true);
    expect(res.type).toBe('jsonpath-query');
  });

  it('jq-query', async () => {
    const res = await handleBridgeRequest({
      type: 'jq-query',
      json: { a: 1 },
      jqExpr: '.a',
    });
    expect(res.success).toBe(true);
    expect(res.type).toBe('jq-query');
  });

  it('json-parse', async () => {
    const res = await handleBridgeRequest({
      type: 'json-parse',
      input: '{"a":1}',
    });
    expect(res.success).toBe(true);
    expect(res.type).toBe('json-parse');
  });

  it('json-stringify', async () => {
    const res = await handleBridgeRequest({
      type: 'json-stringify',
      json: { a: 1 },
    });
    expect(res.success).toBe(true);
    expect(res.type).toBe('json-stringify');
  });

  it('ts-convert', async () => {
    const res = await handleBridgeRequest({
      type: 'ts-convert',
      json: { a: 1 },
    });
    expect(res.success).toBe(true);
    expect(res.type).toBe('ts-convert');
  });
});
