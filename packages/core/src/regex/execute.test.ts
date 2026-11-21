import { describe, it, expect } from 'vitest';
import { executeRegex } from './execute.js';

describe('executeRegex - basic matching', () => {
  it('finds all matches with global flag', () => {
    const result = executeRegex('hello world hello', 'hello', { global: true });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].value).toBe('hello');
    expect(result.matches[0].index).toBe(0);
    expect(result.matches[1].index).toBe(12);
  });

  it('finds single match without global flag', () => {
    const result = executeRegex('hello world', 'hello', { global: false });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0].value).toBe('hello');
  });

  it('returns no matches when pattern not found', () => {
    const result = executeRegex('hello world', 'xyz', { global: true });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(0);
  });

  it('handles capturing groups', () => {
    const result = executeRegex('abc123 def456', '(?<word>[a-zA-Z]+)(?<num>\\d+)', { global: true });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].groups).toEqual({ word: 'abc', num: '123' });
    expect(result.matches[1].groups).toEqual({ word: 'def', num: '456' });
  });

  it('marks fullMatch when pattern matches entire input', () => {
    const result = executeRegex('hello', 'hello', { global: true });
    expect(result.fullMatch).toBe(true);
  });

  it('marks fullMatch false when pattern matches partial input', () => {
    const result = executeRegex('hello world', 'hello', { global: true });
    expect(result.fullMatch).toBe(false);
  });
});

describe('executeRegex - edge cases', () => {
  it('handles empty input', () => {
    const result = executeRegex('', 'hello', { global: true });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(0);
  });

  it('handles empty pattern', () => {
    const result = executeRegex('hello', '', { global: true });
    // Empty pattern matches at every position
    expect(result.valid).toBe(true);
    expect(result.matches.length).toBeGreaterThan(0);
  });

  it('handles zero-length matches without infinite loop', () => {
    const result = executeRegex('abc', '(?=a)', { global: true });
    expect(result.valid).toBe(true);
    // Should not hang or throw
    expect(result.matches.length).toBeGreaterThanOrEqual(0);
  });

  it('handles invalid regex pattern', () => {
    const result = executeRegex('hello', '[invalid', { global: true });
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.matches).toHaveLength(0);
  });

  it('rejects ReDoS-prone patterns before execution', () => {
    // This pattern has nested quantifiers - classic ReDoS
    const result = executeRegex(
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      '^(a+)+b$',
      { global: true, maxSteps: 100 },
    );
    expect(result.valid).toBe(true);
    expect(result.error).toBeDefined();
    expect(result.error).toContain('ReDoS');
    expect(result.matches).toHaveLength(0);
  });

  it('rejects other nested-quantifier shapes', () => {
    for (const pattern of ['(\\w+)*', '(a*)*', '(?:a+)+', '([a-z]+)+$']) {
      const result = executeRegex('aaaa', pattern, { global: true });
      expect(result.error, pattern).toContain('ReDoS');
      expect(result.matches, pattern).toHaveLength(0);
    }
  });

  it('does not reject a quantified group without inner quantifiers', () => {
    const result = executeRegex('abcabc', '(abc)+', { global: true });
    expect(result.error).toBeUndefined();
    expect(result.matches).toHaveLength(1);
    expect(result.fullMatch).toBe(true);
  });

  it('stops and reports once the step budget is exhausted', () => {
    const result = executeRegex('aaaaaaaaaa', 'a', { global: true, maxSteps: 5 });
    expect(result.valid).toBe(true);
    expect(result.error).toContain('step limit');
    expect(result.matches).toHaveLength(2);
    expect(result.stepsTaken).toBeGreaterThan(5);
  });

  it('handles normal patterns with step limit', () => {
    const result = executeRegex('hello world', 'hello', {
      global: true,
      maxSteps: 100,
    });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(1);
    expect(result.error).toBeUndefined();
  });

  it('handles word boundary pattern', () => {
    const result = executeRegex('hello world foo bar', '\\b\\w+\\b', { global: true });
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(4);
  });

  it('handles email-like pattern', () => {
    const result = executeRegex(
      'contact: user@example.com and admin@test.org',
      '[\\w.+-]+@[\\w-]+\\.[\\w.]+',
      { global: true },
    );
    expect(result.valid).toBe(true);
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].value).toBe('user@example.com');
    expect(result.matches[1].value).toBe('admin@test.org');
  });
});
