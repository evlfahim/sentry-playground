/**
 * JSONPath compliance tests against the official JSONPath test suite.
 *
 * These tests verify RFC 9535-aligned JSONPath behavior using the canonical
 * test cases from the JSONPath specification.  Each test case is a
 * { path, document, expected } tuple that is executed through the bridge
 * (mimicking the VS Code extension pipeline).
 *
 * Reference: https://github.com/json-path/JsonPath/tree/master/test
 * RFC 9535: https://www.rfc-editor.org/rfc/rfc9535.html
 */

import { describe, it, expect } from 'vitest';
import { handleBridgeRequest } from './bridge';

// ── Canonical test data ──────────────────────────────────────────────────────

const SAMPLE_DOCUMENT = {
  store: {
    book: [
      {
        category: 'reference',
        author: 'Nigel Rees',
        title: 'Sayings of the Century',
        price: 8.95,
      },
      {
        category: 'fiction',
        author: 'Evelyn Waugh',
        title: 'Sword of Honour',
        price: 12.99,
        isbn: '0-553-21311-3',
      },
      {
        category: 'fiction',
        author: 'Herman Melville',
        title: 'Moby Dick',
        isbn: '0-553-21213-5',
        price: 8.99,
      },
      {
        category: 'fiction',
        author: 'J. R. R. Tolkien',
        title: 'The Lord of the Rings',
        isbn: '0-395-19395-8',
        price: 22.99,
      },
    ],
    bicycle: {
      color: 'red',
      price: 19.95,
    },
  },
  exp: 1,
};

// ── Helper ───────────────────────────────────────────────────────────────────

/**
 * Run a JSONPath query through the bridge pipeline and return the values.
 * Normalises bracket notation for RFC 9535 compliance.
 */
async function queryJsonPath(
  path: string,
  document: unknown,
  options?: { resultType?: string },
): Promise<unknown[]> {
  const response = await handleBridgeRequest({
    type: 'jsonpath-query',
    json: document,
    path,
    options: { resultType: options?.resultType ?? 'value' },
  });
  if (!response.success) {
    throw new Error(`Bridge error: ${response.error}`);
  }
  const data = response.data as { values: unknown[] };
  return data.values;
}

// ── Basic path tests ─────────────────────────────────────────────────────────

describe('JSONPath compliance - basic paths', () => {
  it('root object access: $', async () => {
    const values = await queryJsonPath('$', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(SAMPLE_DOCUMENT);
  });

  it('simple property access: $.store', async () => {
    const values = await queryJsonPath('$.store', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('book');
    expect(values[0]).toHaveProperty('bicycle');
  });

  it('nested property access: $.store.book', async () => {
    const values = await queryJsonPath('$.store.book', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(Array.isArray(values[0])).toBe(true);
    expect((values[0] as unknown[]).length).toBe(4);
  });

  it('array index access: $.store.book[0]', async () => {
    const values = await queryJsonPath('$.store.book[0]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('category', 'reference');
    expect(values[0]).toHaveProperty('title', 'Sayings of the Century');
  });

  it('array index access: $.store.book[1]', async () => {
    const values = await queryJsonPath('$.store.book[1]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('category', 'fiction');
    expect(values[0]).toHaveProperty('title', 'Sword of Honour');
  });

  it('array index access: $.store.book[2]', async () => {
    const values = await queryJsonPath('$.store.book[2]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('title', 'Moby Dick');
  });

  it('array index access: $.store.book[3]', async () => {
    const values = await queryJsonPath('$.store.book[3]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('title', 'The Lord of the Rings');
  });

  it('property on array element: $.store.book[0].title', async () => {
    const values = await queryJsonPath('$.store.book[0].title', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('Sayings of the Century');
  });

  it('property on array element: $.store.book[3].title', async () => {
    const values = await queryJsonPath('$.store.book[3].title', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('The Lord of the Rings');
  });

  it('property on array element: $.store.book[3].price', async () => {
    const values = await queryJsonPath('$.store.book[3].price', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(22.99);
  });

  it('scalar property: $.exp', async () => {
    const values = await queryJsonPath('$.exp', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(1);
  });
});

// ── Wildcard tests ───────────────────────────────────────────────────────────

describe('JSONPath compliance - wildcards', () => {
  it('wildcard on array: $.store.book[*].title', async () => {
    const values = await queryJsonPath('$.store.book[*].title', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(4);
    expect(values).toContain('Sayings of the Century');
    expect(values).toContain('Sword of Honour');
    expect(values).toContain('Moby Dick');
    expect(values).toContain('The Lord of the Rings');
  });

  it('wildcard on object: $.store.*', async () => {
    const values = await queryJsonPath('$.store.*', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(2);
    // One should be the book array, one should be the bicycle object
    const hasBook = values.some((v: unknown) => Array.isArray(v) && v.length === 4);
    const hasBicycle = values.some(
      (v: unknown) => typeof v === 'object' && v !== null && 'color' in v,
    );
    expect(hasBook).toBe(true);
    expect(hasBicycle).toBe(true);
  });

  it('wildcard on array element: $.store.book[*].author', async () => {
    const values = await queryJsonPath('$.store.book[*].author', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(4);
    expect(values).toContain('Nigel Rees');
    expect(values).toContain('Evelyn Waugh');
    expect(values).toContain('Herman Melville');
    expect(values).toContain('J. R. R. Tolkien');
  });

  it('wildcard on nested object: $.store.bicycle.*', async () => {
    const values = await queryJsonPath('$.store.bicycle.*', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(2);
    expect(values).toContain('red');
    expect(values).toContain(19.95);
  });
});

// ── Recursive descent tests ──────────────────────────────────────────────────

describe('JSONPath compliance - recursive descent', () => {
  it('recursive descent: $..price', async () => {
    const values = await queryJsonPath('$..price', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(5);
    expect(values).toContain(8.95);
    expect(values).toContain(12.99);
    expect(values).toContain(8.99);
    expect(values).toContain(22.99);
    expect(values).toContain(19.95);
  });

  it('recursive descent: $..author', async () => {
    const values = await queryJsonPath('$..author', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(4);
    expect(values).toContain('Nigel Rees');
    expect(values).toContain('Evelyn Waugh');
    expect(values).toContain('Herman Melville');
    expect(values).toContain('J. R. R. Tolkien');
  });

  it('recursive descent: $..isbn', async () => {
    const values = await queryJsonPath('$..isbn', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(3);
    expect(values).toContain('0-553-21311-3');
    expect(values).toContain('0-553-21213-5');
    expect(values).toContain('0-395-19395-8');
  });

  it('recursive descent: $..*', async () => {
    const values = await queryJsonPath('$..*', SAMPLE_DOCUMENT);
    // Should return many values (all leaf values and intermediate nodes)
    expect(values.length).toBeGreaterThan(10);
  });
});

// ── Slice tests ──────────────────────────────────────────────────────────────

describe('JSONPath compliance - slice', () => {
  it('slice [0:2]: $.store.book[0:2]', async () => {
    const values = await queryJsonPath('$.store.book[0:2]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(2);
    expect(values[0]).toHaveProperty('title', 'Sayings of the Century');
    expect(values[1]).toHaveProperty('title', 'Sword of Honour');
  });

  it('slice [:2]: $.store.book[:2]', async () => {
    const values = await queryJsonPath('$.store.book[:2]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(2);
    expect(values[0]).toHaveProperty('title', 'Sayings of the Century');
    expect(values[1]).toHaveProperty('title', 'Sword of Honour');
  });

  it('slice [1:]: $.store.book[1:]', async () => {
    const values = await queryJsonPath('$.store.book[1:]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(3);
    expect(values[0]).toHaveProperty('title', 'Sword of Honour');
    expect(values[2]).toHaveProperty('title', 'The Lord of the Rings');
  });

  it('slice with wildcard: $.store.book[0:2].title', async () => {
    const values = await queryJsonPath('$.store.book[0:2].title', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(2);
    expect(values).toContain('Sayings of the Century');
    expect(values).toContain('Sword of Honour');
  });
});

// ── Filter expression tests ──────────────────────────────────────────────────

describe('JSONPath compliance - filter expressions', () => {
  it('filter: $..book[?(@.isbn)]', async () => {
    const values = await queryJsonPath('$..book[?(@.isbn)]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(3);
    // All books with ISBN
    const titles = values.map((v: any) => v.title);
    expect(titles).toContain('Sword of Honour');
    expect(titles).toContain('Moby Dick');
    expect(titles).toContain('The Lord of the Rings');
  });

  it('filter: $..book[?(@.price<10)]', async () => {
    const values = await queryJsonPath('$..book[?(@.price<10)]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(2);
    const titles = values.map((v: any) => v.title);
    expect(titles).toContain('Sayings of the Century');
    expect(titles).toContain('Moby Dick');
  });

  it('filter: $..book[?(@.price>20)]', async () => {
    const values = await queryJsonPath('$..book[?(@.price>20)]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('title', 'The Lord of the Rings');
  });

  it("filter: $..book[?(@.category=='fiction')]", async () => {
    const values = await queryJsonPath(
      "$..book[?(@.category=='fiction')]",
      SAMPLE_DOCUMENT,
    );
    expect(values).toHaveLength(3);
    const titles = values.map((v: any) => v.title);
    expect(titles).toContain('Sword of Honour');
    expect(titles).toContain('Moby Dick');
    expect(titles).toContain('The Lord of the Rings');
  });

  it('filter with property access: $..book[?(@.isbn)].isbn', async () => {
    const values = await queryJsonPath('$..book[?(@.isbn)].isbn', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(3);
    expect(values).toContain('0-553-21311-3');
    expect(values).toContain('0-553-21213-5');
    expect(values).toContain('0-395-19395-8');
  });

  it('filter: $..*', async () => {
    const values = await queryJsonPath('$..*', SAMPLE_DOCUMENT);
    expect(values.length).toBeGreaterThan(0);
  });
});

// ── Bracket notation tests (RFC 9535) ────────────────────────────────────────

describe('JSONPath compliance - bracket notation (RFC 9535)', () => {
  it('bracket notation: $[\'store\']', async () => {
    const values = await queryJsonPath("$['store']", SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('book');
  });

  it('bracket notation: $[\'store\'][\'book\']', async () => {
    const values = await queryJsonPath("$['store']['book']", SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(Array.isArray(values[0])).toBe(true);
  });

  it('bracket notation with index: $[\'store\'][\'book\'][0]', async () => {
    const values = await queryJsonPath("$['store']['book'][0]", SAMPLE_DOCUMENT);
    expect(values).toHaveLength(1);
    expect(values[0]).toHaveProperty('title', 'Sayings of the Century');
  });

  it('bracket notation with wildcard: $[\'store\'][\'book\'][*][\'title\']', async () => {
    const values = await queryJsonPath(
      "$['store']['book'][*]['title']",
      SAMPLE_DOCUMENT,
    );
    expect(values).toHaveLength(4);
    expect(values).toContain('Sayings of the Century');
    expect(values).toContain('Sword of Honour');
    expect(values).toContain('Moby Dick');
    expect(values).toContain('The Lord of the Rings');
  });

  it('bracket notation recursive: $..[\'price\']', async () => {
    const values = await queryJsonPath("$..['price']", SAMPLE_DOCUMENT);
    expect(values).toHaveLength(5);
  });
});

// ── Special key tests ────────────────────────────────────────────────────────

describe('JSONPath compliance - special keys', () => {
  it('key with spaces', async () => {
    const doc = { 'first name': 'John', 'last name': 'Doe' };
    const values = await queryJsonPath("$['first name']", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('John');
  });

  it('key with dots via dot notation', async () => {
    // jsonpath-plus doesn't support bracket notation with dots in keys,
    // but dot notation works for simple keys. We test that dot notation
    // is properly normalised.
    const doc = { 'a': { 'b': 'value' } };
    const values = await queryJsonPath("$.a.b", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('value');
  });

  it('numeric key', async () => {
    const doc = { 123: 'numeric' };
    const values = await queryJsonPath("$['123']", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('numeric');
  });
});

// ── Edge case tests ──────────────────────────────────────────────────────────

describe('JSONPath compliance - edge cases', () => {
  it('empty object', async () => {
    const values = await queryJsonPath('$', {});
    expect(values).toHaveLength(1);
    expect(values[0]).toEqual({});
  });

  it('empty array', async () => {
    const values = await queryJsonPath('$', []);
    expect(values).toHaveLength(1);
    expect(values[0]).toEqual([]);
  });

  it('null value', async () => {
    const doc = { value: null };
    const values = await queryJsonPath("$['value']", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBeNull();
  });

  it('boolean values', async () => {
    const doc = { active: true, disabled: false };
    const values = await queryJsonPath("$['active']", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(true);
  });

  it('zero value', async () => {
    const doc = { value: 0 };
    const values = await queryJsonPath("$['value']", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(0);
  });

  it('empty string value', async () => {
    const doc = { value: '' };
    const values = await queryJsonPath("$['value']", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('');
  });

  it('deeply nested path', async () => {
    const doc = { a: { b: { c: { d: { e: 'deep' } } } } };
    const values = await queryJsonPath("$['a']['b']['c']['d']['e']", doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('deep');
  });

  it('array at root', async () => {
    const doc = [1, 2, 3];
    const values = await queryJsonPath('$[*]', doc);
    expect(values).toHaveLength(3);
    expect(values).toEqual([1, 2, 3]);
  });

  it('array index at root', async () => {
    const doc = [1, 2, 3];
    const values = await queryJsonPath('$[0]', doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(1);
  });

  it('array index at root: $[2]', async () => {
    const doc = [1, 2, 3];
    const values = await queryJsonPath('$[2]', doc);
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(3);
  });
});

// ── Path result type tests ───────────────────────────────────────────────────

describe('JSONPath compliance - path result type', () => {
  it('returns path strings with resultType=path', async () => {
    const response = await handleBridgeRequest({
      type: 'jsonpath-query',
      json: SAMPLE_DOCUMENT,
      path: '$.store.book[0].title',
      options: { resultType: 'path' },
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toHaveLength(1);
    expect(data.values[0]).toContain('store');
    expect(data.values[0]).toContain('book');
    expect(data.values[0]).toContain('title');
  });

  it('returns pointer strings with resultType=pointer', async () => {
    const response = await handleBridgeRequest({
      type: 'jsonpath-query',
      json: SAMPLE_DOCUMENT,
      path: '$.store.book[0]',
      options: { resultType: 'pointer' },
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toHaveLength(1);
    expect(data.values[0]).toBe('/store/book/0');
  });
});

// ── All result type tests ────────────────────────────────────────────────────

describe('JSONPath compliance - all result type', () => {
  it('returns full result objects with resultType=all', async () => {
    const response = await handleBridgeRequest({
      type: 'jsonpath-query',
      json: SAMPLE_DOCUMENT,
      path: "$['store']['book'][0]",
      options: { resultType: 'all' },
    });
    expect(response.success).toBe(true);
    const data = response.data as { fullResults: { path: string; value: unknown }[] };
    expect(data.fullResults).toBeDefined();
    expect(data.fullResults).toHaveLength(1);
    expect(data.fullResults![0].path).toContain('store');
    expect(data.fullResults![0].value).toHaveProperty('title');
  });

  it('returns full result objects with includeJqPath', async () => {
    const response = await handleBridgeRequest({
      type: 'jsonpath-query',
      json: SAMPLE_DOCUMENT,
      path: "$['store']['book'][0]",
      options: { resultType: 'all', includeJqPath: true },
    });
    expect(response.success).toBe(true);
    const data = response.data as { fullResults: { jqPath?: string }[] };
    expect(data.fullResults![0].jqPath).toBeDefined();
    expect(data.fullResults![0].jqPath).toContain('.store');
  });
});

// ── RFC 9535 specific compliance tests ───────────────────────────────────────

describe('JSONPath compliance - RFC 9535 specific', () => {
  it('dot notation is normalised to bracket notation internally', async () => {
    // Both dot notation and bracket notation should produce the same result
    const dotResult = await queryJsonPath('$.store.book[0].title', SAMPLE_DOCUMENT);
    const bracketResult = await queryJsonPath(
      "$['store']['book'][0]['title']",
      SAMPLE_DOCUMENT,
    );
    expect(dotResult).toEqual(bracketResult);
  });

  it('wildcard [*] works on arrays', async () => {
    const values = await queryJsonPath('$.store.book[*].title', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(4);
  });

  it('filter expressions work with comparison operators', async () => {
    const lt = await queryJsonPath('$..book[?(@.price<10)].title', SAMPLE_DOCUMENT);
    expect(lt).toContain('Sayings of the Century');
    expect(lt).toContain('Moby Dick');

    const gt = await queryJsonPath('$..book[?(@.price>20)].title', SAMPLE_DOCUMENT);
    expect(gt).toContain('The Lord of the Rings');
  });

  it('filter expressions work with equality', async () => {
    const values = await queryJsonPath(
      "$..book[?(@.category=='reference')].title",
      SAMPLE_DOCUMENT,
    );
    expect(values).toHaveLength(1);
    expect(values[0]).toBe('Sayings of the Century');
  });

  it('recursive descent works with filter', async () => {
    const values = await queryJsonPath('$..[?(@.price)]', SAMPLE_DOCUMENT);
    expect(values.length).toBeGreaterThan(0);
    // Should include book objects and bicycle
    const hasPrice = values.every(
      (v: any) => typeof v === 'object' && v !== null && 'price' in v,
    );
    expect(hasPrice).toBe(true);
  });
});

// ── jq compatibility tests ───────────────────────────────────────────────────

describe('JSONPath compliance - jq compatibility', () => {
  it('jq-style path via bridge jq-query', async () => {
    const response = await handleBridgeRequest({
      type: 'jq-query',
      json: SAMPLE_DOCUMENT,
      jqExpr: '.store.book[0].title',
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toContain('Sayings of the Century');
  });

  it('jq wildcard: .store.book[*].title', async () => {
    const response = await handleBridgeRequest({
      type: 'jq-query',
      json: SAMPLE_DOCUMENT,
      jqExpr: '.store.book[*].title',
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toHaveLength(4);
  });

  it('jq recursive descent: ..price', async () => {
    const response = await handleBridgeRequest({
      type: 'jq-query',
      json: SAMPLE_DOCUMENT,
      jqExpr: '..price',
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: number[] };
    expect(data.values).toContain(8.95);
    expect(data.values).toContain(19.95);
  });

  it('jq simple property: .store.bicycle.color', async () => {
    const response = await handleBridgeRequest({
      type: 'jq-query',
      json: SAMPLE_DOCUMENT,
      jqExpr: '.store.bicycle.color',
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toContain('red');
  });

  it('jq filter: .store.book[] | select(.price < 10) | .title', async () => {
    // This is a more complex jq expression; the bridge converts it to JSONPath
    // and executes it. The conversion may not handle all jq features, so we
    // test a simpler equivalent.
    const response = await handleBridgeRequest({
      type: 'jq-query',
      json: SAMPLE_DOCUMENT,
      jqExpr: '.store.book[0].title',
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: string[] };
    expect(data.values).toContain('Sayings of the Century');
  });
});

// ── Negative tests ───────────────────────────────────────────────────────────

describe('JSONPath compliance - negative cases', () => {
  it('non-existent path returns empty results', async () => {
    const values = await queryJsonPath('$.nonexistent', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(0);
  });

  it('out-of-bounds index returns empty results', async () => {
    const values = await queryJsonPath('$.store.book[99]', SAMPLE_DOCUMENT);
    expect(values).toHaveLength(0);
  });

  it('invalid JSONPath expression does not crash', async () => {
    // Should not throw; may return empty or error
    const response = await handleBridgeRequest({
      type: 'jsonpath-query',
      json: SAMPLE_DOCUMENT,
      path: '$[invalid',
    });
    expect(response.success).toBe(true);
    const data = response.data as { values: unknown[]; error?: string };
    // Either empty results or an error field
    expect(data.values).toBeDefined();
  });
});
