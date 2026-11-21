/**
 * Web Worker for offloading regex and JSONPath execution.
 *
 * Keeps the main UI thread responsive by running CPU-intensive operations
 * (regex matching, regexp-tree analysis, JSONPath queries) in a background
 * worker thread.
 *
 * Message protocol (postMessage):
 *   { id, type: 'regex-execute',   input, pattern, options }
 *   { id, type: 'regex-analyze',   pattern, flags }
 *   { id, type: 'jsonpath-query',  json, path, options }
 *   { id, type: 'jq-query',        json, jqExpr, options }
 *   { id, type: 'json-parse',      input }
 *   { id, type: 'json-stringify',  json, indent }
 *   { id, type: 'ts-convert',      json, options }
 *
 * Response format:
 *   { id, type: '<same>',  success: true,  data: ... }
 *   { id, type: '<same>',  success: false, error: ... }
 */

import {
  executeRegex,
  analyzeRegex,
  queryJSONPath,
  queryWithJq,
  parseJSON,
  stringifyJSON,
  convertToTypeScript,
} from '@sentry-playground/core';

// ── Message types ────────────────────────────────────────────────────────────

interface BaseMessage {
  id: number;
  type: string;
}

interface RegexExecuteMessage extends BaseMessage {
  type: 'regex-execute';
  input: string;
  pattern: string;
  options?: { maxSteps?: number; global?: boolean };
}

interface RegexAnalyzeMessage extends BaseMessage {
  type: 'regex-analyze';
  pattern: string;
  flags?: string;
}

interface JsonPathQueryMessage extends BaseMessage {
  type: 'jsonpath-query';
  json: unknown;
  path: string;
  options?: Record<string, unknown>;
}

interface JqQueryMessage extends BaseMessage {
  type: 'jq-query';
  json: unknown;
  jqExpr: string;
  options?: Record<string, unknown>;
}

interface JsonParseMessage extends BaseMessage {
  type: 'json-parse';
  input: string;
}

interface JsonStringifyMessage extends BaseMessage {
  type: 'json-stringify';
  json: unknown;
  indent?: number | string;
}

interface TsConvertMessage extends BaseMessage {
  type: 'ts-convert';
  json: unknown;
  options?: Record<string, unknown>;
}

type WorkerMessage =
  | RegexExecuteMessage
  | RegexAnalyzeMessage
  | JsonPathQueryMessage
  | JqQueryMessage
  | JsonParseMessage
  | JsonStringifyMessage
  | TsConvertMessage;

interface WorkerResponse<T = unknown> {
  id: number;
  type: string;
  success: boolean;
  data?: T;
  error?: string;
}

// ── Worker handler ───────────────────────────────────────────────────────────

function handleSync(message: WorkerMessage): WorkerResponse {
  switch (message.type) {
    case 'regex-execute': {
      const result = executeRegex(
        message.input,
        message.pattern,
        message.options,
      );
      return { id: message.id, type: message.type, success: true, data: result };
    }

    case 'regex-analyze': {
      const result = analyzeRegex(message.pattern, message.flags);
      return { id: message.id, type: message.type, success: true, data: result };
    }

    case 'jsonpath-query': {
      const result = queryJSONPath(
        message.json,
        message.path,
        message.options as Parameters<typeof queryJSONPath>[2],
      );
      return { id: message.id, type: message.type, success: true, data: result };
    }

    case 'jq-query': {
      const result = queryWithJq(
        message.json,
        message.jqExpr,
        message.options as Parameters<typeof queryWithJq>[2],
      );
      return { id: message.id, type: message.type, success: true, data: result };
    }

    case 'json-parse': {
      const result = parseJSON(message.input);
      return { id: message.id, type: message.type, success: true, data: result };
    }

    case 'json-stringify': {
      const result = stringifyJSON(message.json, message.indent);
      return { id: message.id, type: message.type, success: true, data: result };
    }

    case 'ts-convert': {
      // Async operation — handled separately
      return { id: message.id, type: message.type, success: true, data: { __async__: true } };
    }

    // All message types are handled above; this default is unreachable.
    // TypeScript narrows `message` to `never` here, so we cast to the base type.
    default: {
      const m = message as BaseMessage;
      return {
        id: m.id,
        type: m.type,
        success: false,
        error: `Unknown message type: ${m.type}`,
      };
    }
  }
}

// ── Async handler for ts-convert ─────────────────────────────────────────────

async function handleAsync(message: TsConvertMessage): Promise<WorkerResponse> {
  try {
    const result = await convertToTypeScript(
      message.json,
      message.options as Parameters<typeof convertToTypeScript>[1],
    );
    return { id: message.id, type: message.type, success: true, data: result };
  } catch (err) {
    return {
      id: message.id,
      type: message.type,
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ── Message listener ─────────────────────────────────────────────────────────

self.addEventListener('message', async (event: MessageEvent<WorkerMessage>) => {
  const message = event.data;

  if (message.type === 'ts-convert') {
    // Async operation — handle separately
    const response = await handleAsync(message);
    self.postMessage(response);
    return;
  }

  // Capture id and type before the try block so they're available in catch
  const msgId = message.id;
  const msgType = message.type;

  try {
    const response = handleSync(message);
    self.postMessage(response);
  } catch (err) {
    self.postMessage({
      id: msgId,
      type: msgType,
      success: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});
