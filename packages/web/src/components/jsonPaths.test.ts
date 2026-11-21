import { describe, it, expect } from 'vitest';
import { toJsonPath, toJq, collectContainerPaths } from './jsonPaths';

describe('toJsonPath', () => {
  it('renders the root as $', () => {
    expect(toJsonPath([])).toBe('$');
  });

  it('uses dot notation for identifier keys', () => {
    expect(toJsonPath(['store', 'book_1', '_id'])).toBe('$.store.book_1._id');
  });

  it('uses brackets for array indices', () => {
    expect(toJsonPath(['items', 0, 'tags', 12])).toBe('$.items[0].tags[12]');
    expect(toJsonPath([3])).toBe('$[3]');
  });

  it('quotes keys that are not identifiers', () => {
    expect(toJsonPath(['first name'])).toBe("$['first name']");
    expect(toJsonPath(['a.b'])).toBe("$['a.b']");
    expect(toJsonPath(['0'])).toBe("$['0']");
    expect(toJsonPath([''])).toBe("$['']");
    expect(toJsonPath(['kebab-case'])).toBe("$['kebab-case']");
  });

  it('escapes quotes, backslashes and control characters', () => {
    expect(toJsonPath(["it's"])).toBe("$['it\\'s']");
    expect(toJsonPath(['back\\slash'])).toBe("$['back\\\\slash']");
    expect(toJsonPath(['line\nbreak'])).toBe("$['line\\nbreak']");
    expect(toJsonPath(['\u0001'])).toBe("$['\\u0001']");
  });

  it('keeps distinct locations distinct', () => {
    expect(toJsonPath(['a.b'])).not.toBe(toJsonPath(['a', 'b']));
    expect(toJsonPath(['0'])).not.toBe(toJsonPath([0]));
  });
});

describe('toJq', () => {
  it('renders the root as .', () => {
    expect(toJq([])).toBe('.');
  });

  it('uses dot notation for identifier keys', () => {
    expect(toJq(['store', 'book'])).toBe('.store.book');
  });

  it('uses brackets for array indices', () => {
    expect(toJq(['items', 0])).toBe('.items[0]');
    expect(toJq([0, 1])).toBe('.[0][1]');
  });

  it('quotes keys that are not identifiers', () => {
    expect(toJq(['first name'])).toBe('.["first name"]');
    expect(toJq(['a', 'b-c'])).toBe('.a["b-c"]');
    expect(toJq(['say "hi"'])).toBe('.["say \\"hi\\""]');
  });
});

describe('collectContainerPaths', () => {
  it('returns nothing for primitives', () => {
    expect(collectContainerPaths(42).size).toBe(0);
  });

  it('collects every object and array path', () => {
    const paths = collectContainerPaths({ a: { b: [1, { c: 2 }] }, d: 'x' });
    expect([...paths].sort()).toEqual(['$', '$.a', '$.a.b', '$.a.b[1]'].sort());
  });
});
