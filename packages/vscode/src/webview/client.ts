/**
 * Webview client for the Sentry Playground extension.
 *
 * Communicates with the extension host via `postMessage` using the same
 * message protocol as the web worker client in the web app.
 *
 * Message protocol:
 *   Webview → Extension:  { id, type, ...data }
 *   Extension → Webview:  { id, type, success, data | error }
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

interface WebviewRequest {
  id?: number;
  type: string;
  [key: string]: unknown;
}

interface WebviewResponse<T = unknown> {
  id: number;
  type: string;
  success: boolean;
  data?: T;
  error?: string;
}

// ── Webview client ───────────────────────────────────────────────────────────

export class WebviewClient {
  private pending = new Map<number, { resolve: (value: WebviewResponse) => void; reject: (reason: unknown) => void }>();
  private nextId = 0;
  private disposed = false;

  /**
   * Initialize the message listener. Must be called once after construction.
   */
  init(): void {
    window.addEventListener('message', (event: MessageEvent<WebviewResponse>) => {
      if (this.disposed) return;
      const response = event.data;
      if (response && typeof response === 'object' && 'id' in response && 'type' in response) {
        const pending = this.pending.get(response.id);
        if (pending) {
          this.pending.delete(response.id);
          pending.resolve(response);
        }
      }
    });
  }

  /**
   * Send a message to the extension host and return the response.
   */
  private send<T>(message: WebviewRequest): Promise<T> {
    if (this.disposed) {
      throw new Error('Client has been disposed.');
    }

    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      const msg = { ...message, id };
      this.pending.set(id, {
        resolve: (response: WebviewResponse) => {
          if (response.success) {
            resolve(response.data as T);
          } else {
            reject(new Error(response.error ?? 'Unknown error'));
          }
        },
        reject,
      });
      window.parent.postMessage(msg, '*');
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
   * Dispose the client and clean up listeners.
   */
  dispose(): void {
    this.disposed = true;
    for (const [id, { reject }] of this.pending) {
      reject(new Error('Client disposed'));
      this.pending.delete(id);
    }
  }
}

// ── Singleton instance ───────────────────────────────────────────────────────

export const webviewClient = new WebviewClient();
