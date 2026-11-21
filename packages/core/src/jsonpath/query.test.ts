import { describe, it, expect } from 'vitest';
import {
  queryJSONPath,
  queryWithJq,
  jsonPathToJq,
  normaliseJsonPath,
  jqToJSONPath,
  type JSONPathOptions,
} from './query.js';

const SAMPLE_DATA = {
  store: {
    book: [
      { category: 'fiction', title: 'Book1', price: 10, author: { name: 'Alice', age: 30 } },
      { category: 'non-fiction', title: 'Book2', price: 20, author: { name: 'Bob', age: 25 } },
    ],
    bicycle: { color: 'red', price: 100 },
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// normaliseJsonPath
// ─────────────────────────────────────────────────────────────────────────────

describe('normaliseJsonPath', () => {
  it('converts dot notation to bracket notation', () => {
    expect(normaliseJsonPath('$.store.book')).toBe("$['store']['book']");
  });

  it('preserves bracket notation', () => {
    expect(normaliseJsonPath("$['store']['book'][0]")).toBe("$['store']['book'][0]");
  });

  it('handles mixed notation', () => {
    expect(normaliseJsonPath('$.store.book[0].title')).toBe("$['store']['book'][0]['title']");
  });

  it('handles deeply nested paths', () => {
    expect(normaliseJsonPath('$.a.b.c.d')).toBe("$['a']['b']['c']['d']");
  });

  it('handles array index in middle', () => {
    expect(normaliseJsonPath('$.store.book[1].author.name')).toBe(
      "$['store']['book'][1]['author']['name']",
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// jsonPathToJq
// ─────────────────────────────────────────────────────────────────────────────

describe('jsonPathToJq', () => {
  it('converts simple bracket notation', () => {
    expect(jsonPathToJq("$['store']['book']")).toBe('.store.book');
  });

  it('converts bracket notation with array index', () => {
    expect(jsonPathToJq("$['store']['book'][0]")).toBe('.store.book[0]');
  });

  it('converts bracket notation with special keys', () => {
    expect(jsonPathToJq("$['first name']")).toBe('.["first name"]');
  });

  it('converts bracket notation with dots in key', () => {
    expect(jsonPathToJq("$['a.b']")).toBe('.["a.b"]');
  });

  it('converts bracket notation with quotes in key', () => {
    // The key contains double quotes, so they get escaped in the jq output
    // Input: $['say "hi"']  (JS string literal: "$['say \"hi\"']")
    // Output: .["say \"hi\""]
    expect(jsonPathToJq("$['say \"hi\"']")).toBe('.["say \\"hi\\""]');
  });

  it('handles full path with array index', () => {
    expect(jsonPathToJq("$['store']['book'][0]['title']")).toBe('.store.book[0].title');
  });

  it('handles path with special key and array index', () => {
    expect(jsonPathToJq("$['store']['book'][0]['first name']")).toBe(
      '.store.book[0]["first name"]',
    );
  });

  it('handles empty path', () => {
    expect(jsonPathToJq('$')).toBe('.');
  });

  it('handles single key', () => {
    expect(jsonPathToJq("$['name']")).toBe('.name');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// jqToJSONPath
// ─────────────────────────────────────────────────────────────────────────────

describe('jqToJSONPath', () => {
  it('converts simple jq path', () => {
    expect(jqToJSONPath('.store.book[0].title')).toBe("$['store']['book'][0]['title']");
  });

  it('converts wildcard jq path', () => {
    expect(jqToJSONPath('.store.book[*].title')).toBe("$['store']['book'][*]['title']");
  });

  it('converts bracket notation jq path', () => {
    expect(jqToJSONPath('.["store"]["book"][0]["title"]')).toBe("$['store']['book'][0]['title']");
  });

  it('converts nested jq path', () => {
    expect(jqToJSONPath('.store.book[0].author.name')).toBe(
      "$['store']['book'][0]['author']['name']",
    );
  });

  it('handles root query', () => {
    expect(jqToJSONPath('.')).toBe('$.');
  });

  it('handles special key in jq', () => {
    expect(jqToJSONPath('.["first name"]')).toBe("$['first name']");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// queryJSONPath - basic value queries
// ─────────────────────────────────────────────────────────────────────────────

describe('queryJSONPath - value queries', () => {
  it('returns all values with wildcard', () => {
    const result = queryJSONPath(SAMPLE_DATA, '$..*', { resultType: 'value' });
    expect(result.resultCount).toBeGreaterThan(0);
  });

  it('finds specific nested value', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]['title']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('Book1');
  });

  it('finds all book titles', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][*]['title']");
    expect(result.resultCount).toBe(2);
    expect(result.values).toContain('Book1');
    expect(result.values).toContain('Book2');
  });

  it('handles filter expressions', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][?(@.price > 15)].title");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('Book2');
  });

  it('handles recursive descent', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']..*", { flatten: true });
    expect(result.resultCount).toBeGreaterThan(0);
  });

  it('returns empty results for non-matching path', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['nonexistent']");
    expect(result.resultCount).toBe(0);
    expect(result.values).toEqual([]);
  });

  it('handles root-level queries', () => {
    const result = queryJSONPath(SAMPLE_DATA, '$');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe(SAMPLE_DATA);
  });

  it('handles flatten option', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']..*", { flatten: true });
    expect(result.resultCount).toBeGreaterThan(0);
  });

  it('handles wrap option', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", { wrap: true });
    expect(result.resultCount).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// queryJSONPath - path queries
// ─────────────────────────────────────────────────────────────────────────────

describe('queryJSONPath - path queries', () => {
  it('returns path strings', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", { resultType: 'path' });
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toContain('store');
    expect(result.values[0]).toContain('book');
    expect(result.values[0]).toContain('[0]');
  });

  it('returns multiple paths', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][*].title", {
      resultType: 'path',
    });
    expect(result.resultCount).toBe(2);
  });

  it('returns pointer strings', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", {
      resultType: 'pointer',
    });
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('/store/book/0');
  });

  it('returns parent objects', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]~", {
      resultType: 'parent',
    });
    expect(result.resultCount).toBe(1);
    expect(Array.isArray(result.values[0])).toBe(true);
  });

  it('returns parent property names', () => {
    // Use resultType 'all' to get parentProperty metadata
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", {
      resultType: 'all',
    });
    expect(result.resultCount).toBe(1);
    expect(result.fullResults).toBeDefined();
    expect(result.fullResults![0].parentProperty).toBe('0');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// queryJSONPath - all result type
// ─────────────────────────────────────────────────────────────────────────────

describe('queryJSONPath - all result type', () => {
  it('returns full result objects', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", {
      resultType: 'all',
      includeJqPath: true,
    });
    expect(result.resultCount).toBe(1);
    expect(result.fullResults).toBeDefined();
    expect(result.fullResults!.length).toBe(1);
    expect(result.fullResults![0].path).toContain('store');
    expect(result.fullResults![0].value).toBeDefined();
    expect(result.fullResults![0].jqPath).toBeDefined();
    expect(result.fullResults![0].jqPath).toContain('.store');
  });

  it('returns full result objects without jqPath', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", {
      resultType: 'all',
      includeJqPath: false,
    });
    expect(result.fullResults![0].jqPath).toBeUndefined();
  });

  it('returns multiple full results', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][*].title", {
      resultType: 'all',
    });
    expect(result.resultCount).toBe(2);
    expect(result.fullResults!.length).toBe(2);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// queryJSONPath - error handling
// ─────────────────────────────────────────────────────────────────────────────

describe('queryJSONPath - error handling', () => {
  it('handles invalid JSONPath expression', () => {
    // jsonpath-plus is lenient with some invalid expressions, so we test
    // that it doesn't throw and returns a valid result structure
    const result = queryJSONPath(SAMPLE_DATA, '$[invalid');
    // Either it errors or returns empty results
    expect(result.error || result.resultCount === 0).toBe(true);
  });

  it('handles null json input', () => {
    // jsonpath-plus returns undefined for null json with root path
    const result = queryJSONPath(null, '$');
    // Either returns a null value or empty results (implementation detail)
    if (result.resultCount === 1) {
      expect(result.values[0]).toBeNull();
    } else {
      expect(result.resultCount).toBe(0);
      expect(result.values).toEqual([]);
    }
  });

  it('handles primitive json input', () => {
    const result = queryJSONPath(42, '$');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe(42);
  });

  it('handles array json input', () => {
    const result = queryJSONPath([1, 2, 3], '$[*]');
    expect(result.resultCount).toBe(3);
    expect(result.values).toEqual([1, 2, 3]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// queryWithJq
// ─────────────────────────────────────────────────────────────────────────────

describe('queryWithJq', () => {
  it('converts and executes simple jq path', () => {
    const result = queryWithJq(SAMPLE_DATA, '.store.book[0].title');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('Book1');
  });

  it('converts and executes wildcard jq path', () => {
    const result = queryWithJq(SAMPLE_DATA, '.store.book[*].title');
    expect(result.resultCount).toBe(2);
    expect(result.values).toContain('Book1');
    expect(result.values).toContain('Book2');
  });

  it('converts and executes bracket notation jq path', () => {
    const result = queryWithJq(SAMPLE_DATA, '.["store"]["book"][0]["title"]');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('Book1');
  });

  it('converts and executes nested jq path', () => {
    const result = queryWithJq(SAMPLE_DATA, '.store.book[0].author.name');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('Alice');
  });

  it('handles root query', () => {
    const result = queryWithJq(SAMPLE_DATA, '.');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe(SAMPLE_DATA);
  });

  it('handles special key in jq', () => {
    const data = { 'first name': 'John', 'last name': 'Doe' };
    const result = queryWithJq(data, '.["first name"]');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('John');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Integration: RFC 9535 compliance
// ─────────────────────────────────────────────────────────────────────────────

describe('RFC 9535 compliance', () => {
  it('normalises dot notation to bracket notation by default', () => {
    const result = queryJSONPath(SAMPLE_DATA, '$.store.book[0].title');
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('Book1');
  });

  it('preserves bracket notation when already in RFC 9535 form', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]['title']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('Book1');
  });

  it('supports rfc9535Paths option', () => {
    const result = queryJSONPath(SAMPLE_DATA, '$.store.book[0].title', {
      rfc9535Paths: true,
    });
    expect(result.resultCount).toBe(1);
  });

  it('supports preventEval option', () => {
    // With preventEval, filter expressions should fail
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][?(@.price > 15)].title", {
      preventEval: true,
    });
    // Should error because filter expressions are blocked
    expect(result.error).toBeDefined();
  });

  it('supports parent option', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", {
      parent: true,
    });
    // Should include root as parent
    expect(result.resultCount).toBe(1);
  });

  it('supports parentProperty option', () => {
    const result = queryJSONPath(SAMPLE_DATA, "$['store']['book'][0]", {
      parentProperty: true,
    });
    expect(result.resultCount).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Edge cases
// ─────────────────────────────────────────────────────────────────────────────

describe('Edge cases', () => {
  it('handles empty object', () => {
    const result = queryJSONPath({}, '$');
    expect(result.resultCount).toBe(1);
  });

  it('handles empty array', () => {
    const result = queryJSONPath([], '$');
    expect(result.resultCount).toBe(1);
  });

  it('handles deeply nested paths', () => {
    const data = { a: { b: { c: { d: { e: 'deep' } } } } };
    const result = queryJSONPath(data, "$['a']['b']['c']['d']['e']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('deep');
  });

  it('handles keys with special characters', () => {
    const data = { 'key with spaces': 'value', 'key.with.dots': 'value2' };
    const result = queryJSONPath(data, "$['key with spaces']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('value');
  });

  it('handles numeric keys', () => {
    const data = { 123: 'numeric key' };
    const result = queryJSONPath(data, "$['123']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('numeric key');
  });

  it('handles boolean values', () => {
    const data = { active: true, disabled: false };
    const result = queryJSONPath(data, "$['active']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe(true);
  });

  it('handles null values', () => {
    const data = { value: null };
    const result = queryJSONPath(data, "$['value']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBeNull();
  });

  it('handles empty string values', () => {
    const data = { value: '' };
    const result = queryJSONPath(data, "$['value']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe('');
  });

  it('handles zero values', () => {
    const data = { value: 0 };
    const result = queryJSONPath(data, "$['value']");
    expect(result.resultCount).toBe(1);
    expect(result.values[0]).toBe(0);
  });

  it('handles NaN values', () => {
    const data = { value: NaN };
    const result = queryJSONPath(data, "$['value']");
    expect(result.resultCount).toBe(1);
    expect(Number.isNaN(result.values[0])).toBe(true);
  });
});
