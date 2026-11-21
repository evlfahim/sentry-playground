/**
 * Worker client for the playground worker.
 *
 * Manages a single Web Worker instance and provides a promise-based API
 * for sending messages and receiving responses.
 */

import type {
  RegexResult,
  RegexAnalysis,
  JSONPathQueryResult,
  JSONParseResult,
  TSConversionResult,
  RegexOptions,
  JSONPathOptions,
  TSConversionOptions,
} from '@sentry-playground/core';

// ── Message types ────────────────────────────────────────────────────────────

interface WorkerRequest {
  id?: number;
  type: string;
  [key: string]: unknown;
}

interface WorkerResponse<T = unknown> {
  id: number;
  type: string;
  success: boolean;
  data?: T;
  error?: string;
}

// ── Worker client ────────────────────────────────────────────────────────────

export class PlaygroundWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<number, { resolve: (value: WorkerResponse) => void; reject: (reason: unknown) => void }>();
  private nextId = 0;

  /**
   * Start the worker. Returns a promise that resolves when the worker is ready.
   */
  start(): Promise<void> {
    if (this.worker) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      try {
        // Use Vite's worker bundling: new URL() creates a URL for the worker file
        // which Vite then bundles and loads as a blob URL.
        const workerUrl = new URL('./playground.worker.ts', import.meta.url);
        this.worker = new Worker(workerUrl, { type: 'module' });

        this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
          const response = event.data;
          const pending = this.pending.get(response.id);
          if (pending) {
            this.pending.delete(response.id);
            pending.resolve(response);
          }
        };

        this.worker.onerror = (error: ErrorEvent) => {
          // Reject all pending requests
          for (const [id, { reject }] of this.pending) {
            reject(error);
          }
          this.pending.clear();
          this.worker = null;
          reject(error);
        };

        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Send a message to the worker and return the response.
   */
  private send<T>(message: WorkerRequest): Promise<T> {
    if (!this.worker) {
      throw new Error('Worker not started. Call start() first.');
    }

    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      const msg = { ...message, id };
      this.pending.set(id, {
        resolve: (response: WorkerResponse) => {
          if (response.success) {
            resolve(response.data as T);
          } else {
            reject(new Error(response.error ?? 'Unknown error'));
          }
        },
        reject,
      });
      this.worker!.postMessage(msg);
    });
  }

  /**
   * Execute a regex pattern against input.
   */
  executeRegex(input: string, pattern: string, options?: RegexOptions): Promise<RegexResult> {
    return this.send<RegexResult>({
      type: 'regex-execute',
      input,
      pattern,
      options,
    });
  }

  /**
   * Analyze a regex pattern and return an explanation.
   */
  analyzeRegex(pattern: string, flags?: string): Promise<RegexAnalysis> {
    return this.send<RegexAnalysis>({
      type: 'regex-analyze',
      pattern,
      flags,
    });
  }

  /**
   * Query JSON using a JSONPath expression.
   */
  queryJSONPath(json: unknown, path: string, options?: JSONPathOptions): Promise<JSONPathQueryResult> {
    return this.send<JSONPathQueryResult>({
      type: 'jsonpath-query',
      json,
      path,
      options,
    });
  }

  /**
   * Query JSON using a jq expression.
   */
  queryWithJq(json: unknown, jqExpr: string, options?: JSONPathOptions): Promise<JSONPathQueryResult> {
    return this.send<JSONPathQueryResult>({
      type: 'jq-query',
      json,
      jqExpr,
      options,
    });
  }

  /**
   * Parse a JSON string.
   */
  parseJSON(input: string): Promise<JSONParseResult> {
    return this.send<JSONParseResult>({
      type: 'json-parse',
      input,
    });
  }

  /**
   * Stringify a JSON value.
   */
  stringifyJSON(json: unknown, indent?: number | string): Promise<string> {
    return this.send<string>({
      type: 'json-stringify',
      json,
      indent,
    });
  }

  /**
   * Convert JSON to TypeScript types.
   */
  convertToTypeScript(json: unknown, options?: TSConversionOptions): Promise<TSConversionResult> {
    return this.send<TSConversionResult>({
      type: 'ts-convert',
      json,
      options,
    });
  }

  /**
   * Terminate the worker.
   */
  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.pending.clear();
    }
  }
}

// ── Singleton instance ───────────────────────────────────────────────────────

export const playgroundWorker = new PlaygroundWorkerClient();
