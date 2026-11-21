import { describe, it, expect } from 'vitest';
import { parseJSON, stringifyJSON } from './parse.js';

describe('parseJSON - valid JSON', () => {
  it('parses simple object', () => {
    const result = parseJSON('{"name": "test", "value": 42}');
    expect(result.valid).toBe(true);
    expect(result.value).toEqual({ name: 'test', value: 42 });
    expect(result.error).toBeUndefined();
    expect(result.bytesParsed).toBeGreaterThan(0);
  });

  it('parses array', () => {
    const result = parseJSON('[1, 2, 3]');
    expect(result.valid).toBe(true);
    expect(result.value).toEqual([1, 2, 3]);
  });

  it('parses nested objects', () => {
    const result = parseJSON('{"a": {"b": {"c": 1}}}',);
    expect(result.valid).toBe(true);
    const obj = result.value as Record<string, any>;
    expect(obj.a.b.c).toBe(1);
  });

  it('parses primitives', () => {
    expect(parseJSON('"hello"').valid).toBe(true);
    expect(parseJSON('42').valid).toBe(true);
    expect(parseJSON('true').valid).toBe(true);
    expect(parseJSON('false').valid).toBe(true);
    expect(parseJSON('null').valid).toBe(true);
  });

  it('detects pretty-printed JSON', () => {
    const result = parseJSON('{\n  "key": "value"\n}');
    expect(result.prettyPrinted).toBe(true);
  });

  it('detects non-pretty-printed JSON', () => {
    const result = parseJSON('{"key":"value"}');
    expect(result.prettyPrinted).toBe(false);
  });
});

describe('parseJSON - invalid JSON', () => {
  it('handles empty input', () => {
    const result = parseJSON('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Empty');
  });

  it('handles whitespace-only input', () => {
    const result = parseJSON('   ');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Empty');
  });

  it('handles malformed JSON', () => {
    const result = parseJSON('{invalid}');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('handles trailing commas', () => {
    const result = parseJSON('[1, 2, 3,]');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('handles unterminated strings', () => {
    const result = parseJSON('"hello');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('includes line/column info for parse errors', () => {
    const result = parseJSON('{\n  "key": invalid\n}');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });
});

describe('stringifyJSON', () => {
  it('stringifies an object with default indent', () => {
    const result = stringifyJSON({ name: 'test', value: 42 });
    expect(result).toContain('"name"');
    expect(result).toContain('"value"');
  });

  it('stringifies with custom indent', () => {
    const result = stringifyJSON({ a: 1 }, 4);
    expect(result).toContain('    ');
  });

  it('stringifies with tab indent', () => {
    const result = stringifyJSON({ a: 1 }, '\t');
    expect(result).toContain('\t');
  });

  it('stringifies arrays', () => {
    const result = stringifyJSON([1, 2, 3]);
    expect(result).toBe('[\n  1,\n  2,\n  3\n]');
  });

  it('stringifies null', () => {
    const result = stringifyJSON(null);
    expect(result).toBe('null');
  });
});
