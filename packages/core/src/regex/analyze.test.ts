import { describe, it, expect } from 'vitest';
import { analyzeRegex } from './analyze.js';

const meanings = (pattern: string, flags?: string) =>
  analyzeRegex(pattern, flags).explanation!.components.map(c => c.meaning);

describe('analyzeRegex - valid patterns', () => {
  it('analyzes a simple literal pattern', () => {
    const result = analyzeRegex('hello');
    expect(result.valid).toBe(true);
    expect(result.explanation).toBeDefined();
    expect(result.explanation!.description).toContain('hello');
    expect(result.explanation!.components).toEqual([
      { fragment: 'hello', meaning: 'Literal text "hello"' },
    ]);
  });

  it('analyzes a pattern with character classes', () => {
    const result = analyzeRegex('\\d+');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.map(c => c.fragment)).toEqual(['\\d', '+']);
    expect(result.explanation!.components.some(c => c.meaning.includes('digit'))).toBe(true);
    expect(result.explanation!.components[1].meaning).toContain('1 or more times');
  });

  it('describes bracket character classes', () => {
    expect(meanings('[a-z]')).toEqual(['Any character in the set: a-z']);
    expect(meanings('[^0-9]')).toEqual(['Any character NOT in the set: 0-9']);
  });

  it('analyzes a pattern with anchors', () => {
    const result = analyzeRegex('^hello$');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('Start of string'))).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('End of string'))).toBe(true);
  });

  it('uses line anchors in multiline mode', () => {
    expect(meanings('^a$', 'm')).toEqual([
      'Start of line anchor',
      'Literal character "a"',
      'End of line anchor',
    ]);
  });

  it('analyzes a pattern with alternation', () => {
    const result = analyzeRegex('cat|dog');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('OR'))).toBe(true);
  });

  it('analyzes a pattern with groups', () => {
    const result = analyzeRegex('(\\w+)\\s+(\\d+)');
    expect(result.valid).toBe(true);
    const groups = result.explanation!.components.filter(c => c.meaning.startsWith('Capturing'));
    expect(groups.map(c => c.meaning)).toEqual(['Capturing group #1', 'Capturing group #2']);
  });

  it('numbers named and unnamed capturing groups in order', () => {
    expect(meanings('(?<year>\\d{4})-(\\d{2})').filter(m => m.startsWith('Capturing'))).toEqual([
      'Capturing group #1 named "year"',
      'Capturing group #2',
    ]);
  });

  it('analyzes a pattern with lookaheads', () => {
    const result = analyzeRegex('(?=.*[A-Z])');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('lookahead'))).toBe(true);
  });

  it('keeps a quantified literal separate from the preceding run', () => {
    const result = analyzeRegex('abc+');
    expect(result.explanation!.components.map(c => c.fragment)).toEqual(['ab', 'c', '+']);
  });

  it('distinguishes lazy and bounded quantifiers', () => {
    expect(meanings('a{2,5}?')[1]).toBe(
      'Repeat the previous element between 2 and 5 times (lazy: as few as possible)',
    );
    expect(meanings('a{3}')[1]).toContain('exactly 3 times');
  });

  it('treats escaped metacharacters as literals', () => {
    const result = analyzeRegex('a\\.b');
    expect(result.explanation!.components).toEqual([
      { fragment: 'a\\.b', meaning: 'Literal text "a.b"' },
    ]);
  });

  it('explains backreferences', () => {
    expect(meanings('(a)\\1')).toContain('Backreference to capturing group #1');
  });

  it('fragments always reconstruct the original pattern', () => {
    const patterns = [
      '^(?<user>[\\w.+-]+)@([\\w-]+\\.)+[a-z]{2,}$',
      '(?:https?|ftp):\\/\\/[^\\s/$.?#].[^\\s]*',
      '\\bfoo(?!bar)\\w*?|\\u0041\\x42\\cJ[]',
    ];
    for (const pattern of patterns) {
      const result = analyzeRegex(pattern);
      expect(result.valid).toBe(true);
      expect(result.explanation!.components.map(c => c.fragment).join('')).toBe(pattern);
    }
  });

  it('explains named backreferences and lookbehinds', () => {
    expect(meanings('(?<q>[\'"]).*?\\k<q>')).toContain('Backreference to group named "q" (#1)');
    expect(meanings('(?<=\\$)\\d+')[0]).toBe('Positive lookbehind: what precedes must match');
    expect(meanings('(?<!x)y')[0]).toBe('Negative lookbehind: what precedes must NOT match');
  });

  it('describes open-ended ranges and escaped code points', () => {
    expect(meanings('a{2,}')[1]).toContain('at least 2 times');
    expect(meanings('\\u0041')).toEqual(['Character "A" (U+0041)']);
    expect(meanings('\\cJ')).toEqual(['Control character Ctrl+J (U+000A)']);
  });

  it('maps unescaped slashes back to the original pattern', () => {
    const result = analyzeRegex('[/]a/b');
    expect(result.explanation!.components).toEqual([
      { fragment: '[/]', meaning: 'Any character in the set: /' },
      { fragment: 'a/b', meaning: 'Literal text "a/b"' },
    ]);
  });

  it('reports the engine-normalized source and flags', () => {
    const result = analyzeRegex('a/b', 'gi');
    expect(result.source).toBe('a\\/b');
    expect(result.flags).toBe('gi');
  });
});

describe('analyzeRegex - invalid patterns', () => {
  it('handles invalid regex gracefully', () => {
    const result = analyzeRegex('[invalid');
    expect(result.valid).toBe(false);
    expect(result.error).toBeTruthy();
    expect(result.explanation).toBeUndefined();
  });

  it('rejects invalid flags', () => {
    const result = analyzeRegex('abc', 'xyz');
    expect(result.valid).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it('handles empty pattern', () => {
    const result = analyzeRegex('');
    expect(result.valid).toBe(true);
    expect(result.explanation).toBeDefined();
    expect(result.explanation!.components).toHaveLength(0);
    expect(result.explanation!.description).toContain('Empty pattern');
  });
});
