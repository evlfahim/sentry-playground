/**
 * Webview client for the Sentry Playground extension.
 *
 * Communicates with the extension host through the VS Code webview API
 * (`acquireVsCodeApi().postMessage` / `window` "message" events) using the
 * same message protocol as the web worker client in the web app.
 *
 * Message protocol:
 *   Webview → Extension:  { id, type, ...data }
 *   Extension → Webview:  { id, type, success, data | error }
 *   Extension → Webview:  { type: 'host-show-view', view }   (no id, pushed by the host)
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
import { isHostMessage, type HostMessage } from '../protocol';

// ── VS Code webview API ──────────────────────────────────────────────────────

/** The subset of the object returned by `acquireVsCodeApi()` that we use. */
export interface VsCodeApi {
  postMessage(message: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

let vscodeApi: VsCodeApi | undefined;

/** `acquireVsCodeApi()` may only be called once per webview, so cache it. */
function getVsCodeApi(): VsCodeApi {
  if (!vscodeApi) {
    if (typeof acquireVsCodeApi !== 'function') {
      throw new Error('acquireVsCodeApi is not available; the UI must run inside a VS Code webview.');
    }
    vscodeApi = acquireVsCodeApi();
  }
  return vscodeApi;
}

// ── Message types ────────────────────────────────────────────────────────────

interface WebviewRequest {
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

function isResponse(value: unknown): value is WebviewResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const message = value as { id?: unknown; success?: unknown };
  return typeof message.id === 'number' && typeof message.success === 'boolean';
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

export type HostMessageListener = (message: HostMessage) => void;

// ── Webview client ───────────────────────────────────────────────────────────

export class WebviewClient {
  private readonly pending = new Map<number, Pending>();
  private readonly hostListeners = new Set<HostMessageListener>();
  private nextId = 0;
  private disposed = false;
  private listening = false;

  /**
   * @param api    Webview API; defaults to `acquireVsCodeApi()` on first use.
   * @param target Where host messages arrive; defaults to `window`.
   */
  constructor(
    private api?: VsCodeApi,
    private readonly target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
  ) {}

  private readonly onMessage = (event: MessageEvent): void => {
    if (this.disposed) return;
    const message: unknown = event.data;

    if (isResponse(message)) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.success) {
        pending.resolve(message.data);
      } else {
        pending.reject(new Error(message.error ?? 'Unknown error'));
      }
      return;
    }

    if (isHostMessage(message)) {
      for (const listener of this.hostListeners) {
        listener(message);
      }
    }
  };

  /**
   * Start listening for messages from the extension host. Safe to call more
   * than once; `send` calls it automatically.
   */
  init(): this {
    if (!this.listening && !this.disposed) {
      this.target.addEventListener('message', this.onMessage as EventListener);
      this.listening = true;
    }
    return this;
  }

  /** Subscribe to messages the host pushes (e.g. `host-show-view`). Returns an unsubscribe function. */
  onHostMessage(listener: HostMessageListener): () => void {
    this.hostListeners.add(listener);
    return () => {
      this.hostListeners.delete(listener);
    };
  }

  /** Send a request to the extension host and resolve with the response data. */
  private send<T>(message: WebviewRequest): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new Error('Client has been disposed.'));
    }
    this.init();

    return new Promise<T>((resolve, reject) => {
      const id = ++this.nextId;
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      try {
        if (!this.api) {
          this.api = getVsCodeApi();
        }
        this.api.postMessage({ ...message, id });
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  /** Execute a regex pattern against input. */
  executeRegex(input: string, pattern: string, options?: RegexOptions): Promise<RegexResult> {
    return this.send<RegexResult>({ type: 'regex-execute', input, pattern, options });
  }

  /** Analyze a regex pattern and return an explanation. */
  analyzeRegex(pattern: string, flags?: string): Promise<RegexAnalysis> {
    return this.send<RegexAnalysis>({ type: 'regex-analyze', pattern, flags });
  }

  /** Query JSON using a JSONPath expression. */
  queryJSONPath(json: unknown, path: string, options?: JSONPathOptions): Promise<JSONPathQueryResult> {
    return this.send<JSONPathQueryResult>({ type: 'jsonpath-query', json, path, options });
  }

  /** Query JSON using a jq expression. */
  queryWithJq(json: unknown, jqExpr: string, options?: JSONPathOptions): Promise<JSONPathQueryResult> {
    return this.send<JSONPathQueryResult>({ type: 'jq-query', json, jqExpr, options });
  }

  /** Parse a JSON string. */
  parseJSON(input: string): Promise<JSONParseResult> {
    return this.send<JSONParseResult>({ type: 'json-parse', input });
  }

  /** Stringify a JSON value. */
  stringifyJSON(json: unknown, indent?: number | string): Promise<string> {
    return this.send<string>({ type: 'json-stringify', json, indent });
  }

  /** Convert JSON to TypeScript types. */
  convertToTypeScript(json: unknown, options?: TSConversionOptions): Promise<TSConversionResult> {
    return this.send<TSConversionResult>({ type: 'ts-convert', json, options });
  }

  /** Number of requests still waiting for a response. */
  get pendingCount(): number {
    return this.pending.size;
  }

  /** Stop listening and reject all pending requests. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.listening) {
      this.target.removeEventListener('message', this.onMessage as EventListener);
      this.listening = false;
    }
    for (const { reject } of this.pending.values()) {
      reject(new Error('Client disposed'));
    }
    this.pending.clear();
    this.hostListeners.clear();
  }
}

// ── Singleton instance ───────────────────────────────────────────────────────

export const webviewClient = new WebviewClient();
