/**
 * Tests for the playground worker client.
 *
 * These tests verify the client API surface and message protocol.
 * The Worker constructor is mocked so we can simulate responses.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PlaygroundWorkerClient } from './client';

describe('PlaygroundWorkerClient', () => {
  let client: PlaygroundWorkerClient;
  let mockWorkerInstance: {
    postMessage: ReturnType<typeof vi.fn>;
    onmessage: ((event: MessageEvent) => void) | null;
    onerror: ((event: ErrorEvent) => void) | null;
    terminate: ReturnType<typeof vi.fn>;
    url: string;
  };

  beforeEach(() => {
    mockWorkerInstance = {
      postMessage: vi.fn(),
      onmessage: null,
      onerror: null,
      terminate: vi.fn(),
      url: '',
    };

    // Mock the Worker constructor — always returns the same mock instance
    const MockWorkerClass = vi.fn((url: string) => {
      mockWorkerInstance.url = url;
      return mockWorkerInstance;
    });

    globalThis.Worker = MockWorkerClass as unknown as typeof Worker;

    client = new PlaygroundWorkerClient();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    client.terminate();
  });

  describe('start()', () => {
    it('should create a worker and resolve', async () => {
      await client.start();
      expect(mockWorkerInstance.postMessage).not.toHaveBeenCalled();
      expect(mockWorkerInstance.terminate).not.toHaveBeenCalled();
    });

    it('should be idempotent — calling twice returns immediately', async () => {
      await client.start();
      const result = await client.start();
      expect(result).toBeUndefined();
    });
  });

  describe('executeRegex()', () => {
    it('should throw if worker not started', () => {
      expect(() => client.executeRegex('hello', 'hel')).toThrow('Worker not started');
    });

    it('should send correct message and return result', async () => {
      await client.start();

      const promise = client.executeRegex('hello world', 'hel');

      // Simulate worker response
      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string; input: string; pattern: string };
      expect(lastCall.type).toBe('regex-execute');
      expect(lastCall.input).toBe('hello world');
      expect(lastCall.pattern).toBe('hel');

      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'regex-execute',
          success: true,
          data: {
            pattern: 'hel',
            flags: 'g',
            valid: true,
            matches: [{ value: 'hel', index: 0 }],
            fullMatch: false,
            stepsTaken: 4,
          },
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      const result = await promise;
      expect(result.valid).toBe(true);
      expect(result.matches).toHaveLength(1);
      expect(result.matches[0].value).toBe('hel');
    });

    it('should handle error responses', async () => {
      await client.start();

      const promise = client.executeRegex('hello', 'invalid(regex');

      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string };
      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'regex-execute',
          success: false,
          error: 'Invalid regular expression',
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      await expect(promise).rejects.toThrow('Invalid regular expression');
    });
  });

  describe('analyzeRegex()', () => {
    it('should throw if worker not started', () => {
      expect(() => client.analyzeRegex('test')).toThrow('Worker not started');
    });

    it('should send correct message and return result', async () => {
      await client.start();

      const promise = client.analyzeRegex('\\d+', 'g');

      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string; pattern: string; flags?: string };
      expect(lastCall.type).toBe('regex-analyze');
      expect(lastCall.pattern).toBe('\\d+');
      expect(lastCall.flags).toBe('g');

      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'regex-analyze',
          success: true,
          data: {
            valid: true,
            source: '\\d+',
            flags: 'g',
            explanation: {
              description: '\\d+ matches: One or more digits (greedy).',
              components: [
                { fragment: '\\d', meaning: 'Any digit (0-9)' },
                { fragment: '+', meaning: 'Repeat the previous element 1 or more times (greedy: as many as possible)' },
              ],
            },
          },
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      const result = await promise;
      expect(result.valid).toBe(true);
      expect(result.explanation?.components).toHaveLength(2);
    });
  });

  describe('queryJSONPath()', () => {
    it('should throw if worker not started', () => {
      expect(() => client.queryJSONPath({ a: 1 }, '$.a')).toThrow('Worker not started');
    });

    it('should send correct message and return result', async () => {
      await client.start();

      const promise = client.queryJSONPath({ name: 'test', value: 42 }, '$.name');

      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string; json: unknown; path: string };
      expect(lastCall.type).toBe('jsonpath-query');
      expect(lastCall.json).toEqual({ name: 'test', value: 42 });
      expect(lastCall.path).toBe('$.name');

      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'jsonpath-query',
          success: true,
          data: {
            path: '$.name',
            resultCount: 1,
            values: ['test'],
          },
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      const result = await promise;
      expect(result.resultCount).toBe(1);
      expect(result.values).toEqual(['test']);
    });
  });

  describe('queryWithJq()', () => {
    it('should send correct message', async () => {
      await client.start();

      const promise = client.queryWithJq({ store: { book: [{ title: 'A' }] } }, '.store.book[0].title');

      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string; jqExpr: string };
      expect(lastCall.type).toBe('jq-query');
      expect(lastCall.jqExpr).toBe('.store.book[0].title');

      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'jq-query',
          success: true,
          data: {
            path: "$['store']['book'][0]['title']",
            resultCount: 1,
            values: ['A'],
          },
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      const result = await promise;
      expect(result.values).toEqual(['A']);
    });
  });

  describe('parseJSON()', () => {
    it('should send correct message and return result', async () => {
      await client.start();

      const promise = client.parseJSON('{"key": "value"}');

      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string; input: string };
      expect(lastCall.type).toBe('json-parse');
      expect(lastCall.input).toBe('{"key": "value"}');

      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'json-parse',
          success: true,
          data: {
            valid: true,
            value: { key: 'value' },
            bytesParsed: 16,
            prettyPrinted: false,
          },
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      const result = await promise;
      expect(result.valid).toBe(true);
    });
  });

  describe('stringifyJSON()', () => {
    it('should send correct message and return result', async () => {
      await client.start();

      const promise = client.stringifyJSON({ key: 'value' }, 2);

      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string };
      expect(lastCall.type).toBe('json-stringify');

      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'json-stringify',
          success: true,
          data: '{\n  "key": "value"\n}',
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      const result = await promise;
      expect(result).toBe('{\n  "key": "value"\n}');
    });
  });

  describe('convertToTypeScript()', () => {
    it('should send correct message', async () => {
      await client.start();

      const promise = client.convertToTypeScript({ name: 'test' }, { name: 'User' });

      const lastCall = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string; json: unknown; options?: Record<string, unknown> };
      expect(lastCall.type).toBe('ts-convert');
      expect(lastCall.json).toEqual({ name: 'test' });

      const responseEvent = {
        data: {
          id: lastCall.id,
          type: 'ts-convert',
          success: true,
          data: {
            valid: true,
            code: 'export interface User {\n  name: string;\n}\n',
            lineCount: 3,
          },
        },
      };
      mockWorkerInstance.onmessage?.(responseEvent as MessageEvent);

      const result = await promise;
      expect(result.valid).toBe(true);
      expect(result.code).toContain('export interface User');
    });
  });

  describe('terminate()', () => {
    it('should terminate the worker', async () => {
      await client.start();
      client.terminate();
      expect(mockWorkerInstance.terminate).toHaveBeenCalled();
    });

    it('should be safe to call multiple times', () => {
      client.terminate();
      client.terminate(); // Should not throw
    });
  });

  describe('concurrent requests', () => {
    it('should handle multiple concurrent requests', async () => {
      await client.start();

      const promise1 = client.executeRegex('hello', 'hel');
      const promise2 = client.executeRegex('world', 'wor');

      const call1 = mockWorkerInstance.postMessage.mock.calls[0][0] as { id: number; type: string };
      const call2 = mockWorkerInstance.postMessage.mock.calls[1][0] as { id: number; type: string };

      // Both should have different IDs
      expect(call1.id).not.toBe(call2.id);

      // Respond to both
      mockWorkerInstance.onmessage?.({
        data: {
          id: call1.id,
          type: 'regex-execute',
          success: true,
          data: {
            pattern: 'hel',
            flags: 'g',
            valid: true,
            matches: [{ value: 'hel', index: 0 }],
            fullMatch: false,
            stepsTaken: 4,
          },
        },
      } as MessageEvent);

      mockWorkerInstance.onmessage?.({
        data: {
          id: call2.id,
          type: 'regex-execute',
          success: true,
          data: {
            pattern: 'wor',
            flags: 'g',
            valid: true,
            matches: [{ value: 'wor', index: 0 }],
            fullMatch: false,
            stepsTaken: 4,
          },
        },
      } as MessageEvent);

      const [result1, result2] = await Promise.all([promise1, promise2]);
      expect(result1.matches[0].value).toBe('hel');
      expect(result2.matches[0].value).toBe('wor');
    });
  });
});
