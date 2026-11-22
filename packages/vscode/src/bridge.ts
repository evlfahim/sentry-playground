/**
 * VS Code bridge: maps requests from the extension host (commands) and from
 * webviews (postMessage) onto the pure functions exported by `core`.
 *
 * This module deliberately does NOT import `vscode`, so it can be unit-tested
 * with Vitest and reused by any host. `extension.ts` wires it to VS Code.
 *
 * Request protocol (mirrors the web worker in packages/web):
 *   { type: 'regex-execute',  input, pattern, options? }
 *   { type: 'regex-analyze',  pattern, flags? }
 *   { type: 'jsonpath-query', json, path, options? }
 *   { type: 'jq-query',       json, jqExpr, options? }
 *   { type: 'json-parse',     input }
 *   { type: 'json-stringify', json, indent? }
 *   { type: 'ts-convert',     json, options? }
 *
 * Response format:
 *   { id?, type, success: true,  data }
 *   { id?, type, success: false, error }
 */

import * as core from '@sentry-playground/core';

// ── Request types ────────────────────────────────────────────────────────────

export interface RegexExecuteRequest {
  type: 'regex-execute';
  input: string;
  pattern: string;
  options?: core.RegexOptions;
}

export interface RegexAnalyzeRequest {
  type: 'regex-analyze';
  pattern: string;
  flags?: string;
}

export interface JsonPathQueryRequest {
  type: 'jsonpath-query';
  json: unknown;
  path: string;
  options?: core.JSONPathOptions;
}

export interface JqQueryRequest {
  type: 'jq-query';
  json: unknown;
  jqExpr: string;
  options?: core.JSONPathOptions;
}

export interface JsonParseRequest {
  type: 'json-parse';
  input: string;
}

export interface JsonStringifyRequest {
  type: 'json-stringify';
  json: unknown;
  indent?: number | string;
}

export interface TsConvertRequest {
  type: 'ts-convert';
  json: unknown;
  options?: core.TSConversionOptions;
}

export type BridgeRequest =
  | RegexExecuteRequest
  | RegexAnalyzeRequest
  | JsonPathQueryRequest
  | JqQueryRequest
  | JsonParseRequest
  | JsonStringifyRequest
  | TsConvertRequest;

export type BridgeRequestType = BridgeRequest['type'];

/** Maps each request type to the `core` result it produces. */
export interface BridgeResultMap {
  'regex-execute': core.RegexResult;
  'regex-analyze': core.RegexAnalysis;
  'jsonpath-query': core.JSONPathQueryResult;
  'jq-query': core.JSONPathQueryResult;
  'json-parse': core.JSONParseResult;
  'json-stringify': string;
  'ts-convert': core.TSConversionResult;
}

export interface BridgeResponse<T = unknown> {
  /** Echoed from the request when present (used by webview message passing). */
  id?: number | string;
  type: string;
  success: boolean;
  data?: T;
  error?: string;
}

/** Host settings that supply defaults for requests. */
export interface BridgeSettings {
  /** Default step limit for regex execution (`sentryPlayground.regexMaxSteps`). */
  regexMaxSteps?: number;
}

export const BRIDGE_REQUEST_TYPES: readonly BridgeRequestType[] = [
  'regex-execute',
  'regex-analyze',
  'jsonpath-query',
  'jq-query',
  'json-parse',
  'json-stringify',
  'ts-convert',
];

/**
 * Programmatic command IDs. Each command takes the request payload (without
 * `type`) as its single argument and resolves to the `core` result, e.g.
 *
 *   const result = await vscode.commands.executeCommand(
 *     'sentry-playground.bridge.executeRegex',
 *     { input: 'a1b2', pattern: '\\d' },
 *   );
 */
export const BRIDGE_COMMANDS: Readonly<Record<BridgeRequestType, string>> = {
  'regex-execute': 'sentry-playground.bridge.executeRegex',
  'regex-analyze': 'sentry-playground.bridge.analyzeRegex',
  'jsonpath-query': 'sentry-playground.bridge.queryJsonPath',
  'jq-query': 'sentry-playground.bridge.queryJq',
  'json-parse': 'sentry-playground.bridge.parseJson',
  'json-stringify': 'sentry-playground.bridge.stringifyJson',
  'ts-convert': 'sentry-playground.bridge.convertToTypeScript',
};

// ── Validation ───────────────────────────────────────────────────────────────

export class BridgeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BridgeError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isBridgeRequestType(value: unknown): value is BridgeRequestType {
  return typeof value === 'string' && (BRIDGE_REQUEST_TYPES as readonly string[]).includes(value);
}

function requireString(req: Record<string, unknown>, key: string): string {
  const value = req[key];
  if (typeof value !== 'string') {
    throw new BridgeError(`"${key}" must be a string.`);
  }
  return value;
}

function optionalString(req: Record<string, unknown>, key: string): string | undefined {
  const value = req[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new BridgeError(`"${key}" must be a string when provided.`);
  }
  return value;
}

function optionalRecord<T extends object>(req: Record<string, unknown>, key: string): T | undefined {
  const value = req[key];
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    throw new BridgeError(`"${key}" must be an object when provided.`);
  }
  return req[key] as T;
}

function requireKey(req: Record<string, unknown>, key: string): unknown {
  if (!(key in req)) {
    throw new BridgeError(`"${key}" is required.`);
  }
  return req[key];
}

/**
 * Validate an untrusted request (from a webview or a command argument) and
 * return a typed `BridgeRequest`. Throws `BridgeError` when invalid.
 */
export function validateRequest(raw: unknown): BridgeRequest {
  if (!isRecord(raw)) {
    throw new BridgeError('Request must be an object.');
  }
  const type = raw.type;
  if (!isBridgeRequestType(type)) {
    throw new BridgeError(`Unknown request type: ${String(type)}`);
  }

  switch (type) {
    case 'regex-execute': {
      const options = optionalRecord<Record<string, unknown>>(raw, 'options');
      if (options) {
        const maxSteps = options.maxSteps;
        if (
          maxSteps !== undefined &&
          (typeof maxSteps !== 'number' || !Number.isFinite(maxSteps) || maxSteps <= 0)
        ) {
          throw new BridgeError('"options.maxSteps" must be a positive number.');
        }
        if (options.global !== undefined && typeof options.global !== 'boolean') {
          throw new BridgeError('"options.global" must be a boolean.');
        }
      }
      return {
        type,
        input: requireString(raw, 'input'),
        pattern: requireString(raw, 'pattern'),
        options: optionalRecord<core.RegexOptions>(raw, 'options'),
      };
    }
    case 'regex-analyze':
      return {
        type,
        pattern: requireString(raw, 'pattern'),
        flags: optionalString(raw, 'flags'),
      };
    case 'jsonpath-query':
      return {
        type,
        json: requireKey(raw, 'json'),
        path: requireString(raw, 'path'),
        options: optionalRecord<core.JSONPathOptions>(raw, 'options'),
      };
    case 'jq-query':
      return {
        type,
        json: requireKey(raw, 'json'),
        jqExpr: requireString(raw, 'jqExpr'),
        options: optionalRecord<core.JSONPathOptions>(raw, 'options'),
      };
    case 'json-parse':
      return { type, input: requireString(raw, 'input') };
    case 'json-stringify': {
      const rawIndent = raw.indent;
      let indent: number | string | undefined;
      if (typeof rawIndent === 'number' || typeof rawIndent === 'string') {
        indent = rawIndent;
      } else if (rawIndent !== undefined) {
        throw new BridgeError('"indent" must be a number or string when provided.');
      }
      return { type, json: requireKey(raw, 'json'), indent };
    }
    case 'ts-convert':
      return {
        type,
        json: requireKey(raw, 'json'),
        options: optionalRecord<core.TSConversionOptions>(raw, 'options'),
      };
  }
}

// ── Execution ────────────────────────────────────────────────────────────────

/**
 * Run a validated request against `core` and return its raw result.
 * Throws if `core` throws.
 */
export async function executeRequest(
  request: BridgeRequest,
  settings: BridgeSettings = {},
): Promise<BridgeResultMap[BridgeRequestType]> {
  switch (request.type) {
    case 'regex-execute': {
      const options: core.RegexOptions = { ...request.options };
      if (options.maxSteps === undefined && settings.regexMaxSteps !== undefined) {
        options.maxSteps = settings.regexMaxSteps;
      }
      return core.executeRegex(request.input, request.pattern, options);
    }
    case 'regex-analyze':
      return core.analyzeRegex(request.pattern, request.flags);
    case 'jsonpath-query':
      return core.queryJSONPath(request.json, request.path, request.options);
    case 'jq-query':
      return core.queryWithJq(request.json, request.jqExpr, request.options);
    case 'json-parse':
      return core.parseJSON(request.input);
    case 'json-stringify':
      return core.stringifyJSON(request.json, request.indent);
    case 'ts-convert':
      // TypeScript conversion uses json-schema-to-typescript which is a
      // Node.js-only library. It runs here in the extension host, not in core.
      return convertToTypeScript(request.json, request.options);
  }
}

/**
 * Convert a JSON value to TypeScript types using json-schema-to-typescript.
 * This is Node.js-only and runs in the extension host.
 */
async function convertToTypeScript(
  json: unknown,
  options: core.TSConversionOptions = {},
): Promise<core.TSConversionResult> {
  const {
    name = 'Root',
    bannerComment = '/* Auto-generated by sentry-playground */',
    format = true,
    strictIndexSignatures = false,
  } = options;

  try {
    // Validate that input is a plain object or array
    if (json === null || typeof json !== 'object') {
      // For primitives, generate a simple type
      const typeMap: Record<string, string> = {
        string: 'string',
        number: 'number',
        boolean: 'boolean',
      };
      const tsType = typeMap[typeof json] ?? 'unknown';
      return {
        valid: true,
        code: `export type ${name} = ${tsType};\n`,
        lineCount: 1,
      };
    }

    // Lazy-load json-schema-to-typescript (Node.js-only)
    const { compile: compileSchema } = await import('json-schema-to-typescript');

    const schema = core.buildSchema(json) as any;
    const code = await compileSchema(schema, name, {
      bannerComment,
      format,
      strictIndexSignatures,
      unreachableDefinitions: false,
      declareExternallyReferenced: false,
      additionalProperties: false,
    });

    return {
      valid: true,
      code,
      lineCount: code.split('\n').length,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Validate and run an untrusted request, never throwing. Used for webview
 * messages: the response echoes the request `id` so callers can correlate.
 */
export async function handleBridgeRequest(
  raw: unknown,
  settings: BridgeSettings = {},
): Promise<BridgeResponse> {
  let id: number | string | undefined;
  let type = 'unknown';
  if (isRecord(raw)) {
    const rawId = raw.id;
    if (typeof rawId === 'number' || typeof rawId === 'string') {
      id = rawId;
    }
    const rawType = raw.type;
    if (typeof rawType === 'string') {
      type = rawType;
    }
  }

  try {
    const request = validateRequest(raw);
    const data = await executeRequest(request, settings);
    return { id, type, success: true, data };
  } catch (err) {
    return {
      id,
      type,
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Run a command invocation: `args` is the request payload without `type`.
 * Resolves to the `core` result, or rejects with a `BridgeError` for bad input
 * so `vscode.commands.executeCommand` callers see a rejected promise.
 */
export async function runBridgeCommand<K extends BridgeRequestType>(
  type: K,
  args: unknown,
  settings: BridgeSettings = {},
): Promise<BridgeResultMap[K]> {
  if (!isRecord(args)) {
    throw new BridgeError(`${BRIDGE_COMMANDS[type]} expects a single object argument.`);
  }
  const request = validateRequest({ ...args, type });
  return executeRequest(request, settings) as Promise<BridgeResultMap[K]>;
}

// ── Formatting helpers for command output ────────────────────────────────────

/** Render a regex analysis as plain text for an output channel. */
export function formatRegexAnalysis(analysis: core.RegexAnalysis): string {
  if (!analysis.valid) {
    return `Invalid regex: ${analysis.error ?? 'unknown error'}`;
  }
  const explanation = analysis.explanation;
  if (!explanation) {
    return 'No explanation available for this pattern.';
  }
  const lines = [explanation.description, '', 'Components:'];
  for (const c of explanation.components) {
    lines.push(`  ${c.fragment}  →  ${c.meaning}`);
  }
  return lines.join('\n');
}
