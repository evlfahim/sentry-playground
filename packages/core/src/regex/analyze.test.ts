import { describe, it, expect } from 'vitest';
import { analyzeRegex } from './analyze.js';

describe('analyzeRegex - valid patterns', () => {
  it('analyzes a simple literal pattern', () => {
    const result = analyzeRegex('hello');
    expect(result.valid).toBe(true);
    expect(result.explanation).toBeDefined();
    expect(result.explanation!.description).toContain('hello');
    expect(result.explanation!.components.length).toBeGreaterThan(0);
  });

  it('analyzes a pattern with character classes', () => {
    const result = analyzeRegex('\\d+');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('digit'))).toBe(true);
  });

  it('analyzes a pattern with anchors', () => {
    const result = analyzeRegex('^hello$');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('Start of string'))).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('End of string'))).toBe(true);
  });

  it('analyzes a pattern with alternation', () => {
    const result = analyzeRegex('cat|dog');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('OR'))).toBe(true);
  });

  it('analyzes a pattern with groups', () => {
    const result = analyzeRegex('(\\w+)\\s+(\\d+)');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('Capturing'))).toBe(true);
  });

  it('analyzes a pattern with lookaheads', () => {
    const result = analyzeRegex('(?=.*[A-Z])');
    expect(result.valid).toBe(true);
    expect(result.explanation!.components.some(c => c.meaning.includes('lookahead'))).toBe(true);
  });

  it('provides a simplified pattern', () => {
    const result = analyzeRegex('hello');
    expect(result.simplified).toBeDefined();
    expect(typeof result.simplified).toBe('string');
  });

  it('provides AST representation', () => {
    const result = analyzeRegex('\\d+');
    expect(result.ast).toBeDefined();
    expect(typeof result.ast).toBe('string');
  });
});

describe('analyzeRegex - invalid patterns', () => {
  it('handles invalid regex gracefully', () => {
    const result = analyzeRegex('[invalid');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.error).toBeTruthy();
  });

  it('handles empty pattern', () => {
    const result = analyzeRegex('');
    expect(result.valid).toBe(true);
    expect(result.explanation).toBeDefined();
  });
});
