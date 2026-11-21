import { describe, it, expect } from 'vitest';
import { convertToTypeScript, type TSConversionOptions } from './convert.js';

describe('convertToTypeScript', () => {
  it('converts a simple object to TypeScript interface', async () => {
    const result = await convertToTypeScript(
      { name: 'test', version: 1 },
      { name: 'TestConfig' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export interface TestConfig');
    expect(result.code).toContain('name: string');
    expect(result.code).toContain('version: number');
    expect(result.lineCount).toBeGreaterThan(0);
  });

  it('converts nested objects', async () => {
    const result = await convertToTypeScript(
      { user: { name: 'Alice', age: 30 } },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export interface Root');
    expect(result.code).toContain('user:');
    expect(result.code).toContain('name: string');
    expect(result.code).toContain('age: number');
  });

  it('converts arrays', async () => {
    const result = await convertToTypeScript(
      { items: ['a', 'b', 'c'] },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('items: string[]');
  });

  it('converts arrays of objects', async () => {
    const result = await convertToTypeScript(
      { users: [{ name: 'Alice' }, { name: 'Bob' }] },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('users:');
    expect(result.code).toContain('name: string');
  });

  it('handles empty arrays', async () => {
    const result = await convertToTypeScript(
      { items: [] },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('items:');
  });

  it('handles null values', async () => {
    const result = await convertToTypeScript(
      { value: null },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('value: null');
  });

  it('handles boolean values', async () => {
    const result = await convertToTypeScript(
      { active: true, deleted: false },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('active: boolean');
    expect(result.code).toContain('deleted: boolean');
  });

  it('handles mixed types in object properties', async () => {
    const result = await convertToTypeScript(
      { value: 'hello', count: 42, enabled: true, nothing: null },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('value: string');
    expect(result.code).toContain('count: number');
    expect(result.code).toContain('enabled: boolean');
    expect(result.code).toContain('nothing: null');
  });

  it('handles primitive values', async () => {
    const result = await convertToTypeScript('hello' as unknown as object, {
      name: 'MyString',
    });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export type MyString = string');
  });

  it('handles number primitives', async () => {
    const result = await convertToTypeScript(42 as unknown as object, {
      name: 'MyNumber',
    });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export type MyNumber = number');
  });

  it('handles boolean primitives', async () => {
    const result = await convertToTypeScript(true as unknown as object, {
      name: 'MyBool',
    });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export type MyBool = boolean');
  });

  it('handles null primitive', async () => {
    const result = await convertToTypeScript(null as unknown as object, {
      name: 'MyNull',
    });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export type MyNull = unknown');
  });

  it('handles deep nesting', async () => {
    const result = await convertToTypeScript(
      {
        level1: {
          level2: {
            level3: {
              value: 'deep',
            },
          },
        },
      },
      { name: 'Deep' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('level1:');
    expect(result.code).toContain('level2:');
    expect(result.code).toContain('level3:');
    expect(result.code).toContain('value: string');
  });

  it('respects custom name option', async () => {
    const result = await convertToTypeScript({ foo: 'bar' }, { name: 'CustomName' });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export interface CustomName');
  });

  it('respects bannerComment option', async () => {
    const result = await convertToTypeScript(
      { foo: 'bar' },
      { name: 'Test', bannerComment: '/* My Banner */' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('/* My Banner */');
  });

  it('handles special characters in property names', async () => {
    const result = await convertToTypeScript(
      { 'first-name': 'Alice', 'last_name': 'Smith' },
      { name: 'Person' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('"first-name": string');
    expect(result.code).toContain('last_name: string');
  });

  it('handles arrays with mixed primitive types', async () => {
    const result = await convertToTypeScript(
      { values: [1, 2, 3] },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('values: number[]');
  });

  it('handles deeply nested arrays', async () => {
    const result = await convertToTypeScript(
      { matrix: [[1, 2], [3, 4]] },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('matrix: number[][]');
  });

  it('handles empty object', async () => {
    const result = await convertToTypeScript({}, { name: 'Empty' });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export interface Empty');
  });

  it('handles undefined values by skipping them', async () => {
    const obj: Record<string, unknown> = { a: 1 };
    // @ts-ignore - intentionally testing undefined handling
    obj.b = undefined;
    const result = await convertToTypeScript(obj, { name: 'Root' });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('a: number');
  });

  it('handles function input gracefully', async () => {
    // Functions are converted to { type: 'function' } schema which json-schema-to-typescript handles
    const result = await convertToTypeScript(
      (() => {}) as unknown as object,
      { name: 'FuncType' },
    );
    expect(result.valid).toBe(true);
  });

  it('generates correct line count', async () => {
    const result = await convertToTypeScript(
      { name: 'test', version: 1, active: true },
      { name: 'Config' },
    );
    expect(result.valid).toBe(true);
    expect(result.lineCount).toBeGreaterThan(0);
    expect(result.lineCount).toBe(result.code?.split('\n').length);
  });

  it('handles large nested structure', async () => {
    const data = {
      users: [
        {
          id: 1,
          name: 'Alice',
          email: 'alice@example.com',
          roles: ['admin', 'user'],
          address: {
            street: '123 Main St',
            city: 'Springfield',
            state: 'IL',
            zip: '62701',
          },
        },
        {
          id: 2,
          name: 'Bob',
          email: 'bob@example.com',
          roles: ['user'],
          address: {
            street: '456 Oak Ave',
            city: 'Shelbyville',
            state: 'IL',
            zip: '62565',
          },
        },
      ],
      metadata: {
        total: 2,
        version: '1.0',
        active: true,
      },
    };

    const result = await convertToTypeScript(data, { name: 'UserData' });
    expect(result.valid).toBe(true);
    expect(result.code).toContain('export interface UserData');
    expect(result.code).toContain('users:');
    expect(result.code).toContain('metadata:');
    expect(result.code).toContain('id: number');
    expect(result.code).toContain('name: string');
    expect(result.code).toContain('email: string');
    expect(result.code).toContain('roles: string[]');
    expect(result.code).toContain('address:');
    expect(result.code).toContain('street: string');
    expect(result.code).toContain('city: string');
    expect(result.code).toContain('state: string');
    expect(result.code).toContain('zip: string');
    expect(result.code).toContain('total: number');
    expect(result.code).toContain('version: string');
    expect(result.code).toContain('active: boolean');
  });

  it('handles single-item arrays correctly', async () => {
    const result = await convertToTypeScript(
      { items: [{ name: 'single' }] },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('items:');
    expect(result.code).toContain('name: string');
  });

  it('handles mixed array types (first item determines type)', async () => {
    const result = await convertToTypeScript(
      { items: [{ id: 1, name: 'first' }, { id: 2, name: 'second' }] },
      { name: 'Root' },
    );
    expect(result.valid).toBe(true);
    expect(result.code).toContain('items:');
    expect(result.code).toContain('id: number');
    expect(result.code).toContain('name: string');
  });
});
