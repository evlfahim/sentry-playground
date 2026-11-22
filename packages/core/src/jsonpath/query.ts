/**
 * JSONPath query execution (RFC 9535-aligned) with jq syntax support.
 *
 * RFC 9535 standardises JSONPath syntax and semantics.  This module wraps
 * `jsonpath-plus` and exposes a clean, well-typed API that:
 *
 * - Supports all `jsonpath-plus` result types (`value`, `path`, `pointer`,
 *   `parent`, `parentProperty`, `all`).
 * - Can convert a JSONPath expression into equivalent jq syntax.
 * - Normalises bracket notation for RFC 9535 compliance.
 * - Provides a safe `eval` mode (no JavaScript evaluation in filters).
 */

import { JSONPath } from 'jsonpath-plus';

// ─────────────────────────────────────────────────────────────────────────────
// Public types
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Which piece(s) of information to return for each match.
 *
 * | Value          | Meaning                                          |
 * |----------------|--------------------------------------------------|
 * | `value`        | The matched values only                          |
 * | `path`         | Absolute JSONPath strings (RFC 9535 bracket form)|
 * | `pointer`      | JSON Pointer strings (RFC 6901)                  |
 * | `parent`       | The parent object / array of each match          |
 * | `parentProperty` | The property name / index used to reach each match |
 * | `all`          | Every piece above, returned as an array of objects |
 */
export type JSONPathResultType = 'value' | 'path' | 'pointer' | 'parent' | 'parentProperty' | 'all';

/**
 * Options for a JSONPath query.
 */
export interface JSONPathOptions {
  /**
   * What to return for each match.  Defaults to `'value'`.
   */
  resultType?: JSONPathResultType;

  /**
   * Whether to flatten nested arrays of results into a single flat array.
   * Defaults to `false`.
   */
  flatten?: boolean;

  /**
   * Whether to wrap results in an array.  When `false` and a single result
   * is found, that value is returned directly (not inside an array).
   * Defaults to `true` for consistency.
   */
  wrap?: boolean;

  /**
   * When `true` and a query could return the root node, include the root
   * as a result.  Defaults to `false`.
   */
  parent?: boolean;

  /**
   * When `true` and a query could return the root node, include the
   * `parentProperty` of the root node.  Defaults to `false`.
   */
  parentProperty?: boolean;

  /**
   * Whether to disable JavaScript evaluation in filter expressions.
   * When `true` (the default), filter expressions like `[?(@.price > 10)]`
   * are still supported via jsonpath-plus's built-in safe evaluator.
   * Set to `false` to completely block filter expressions.
   */
  preventEval?: boolean;

  /**
   * When `true`, the returned `path` values are normalised to RFC 9535
   * bracket notation (e.g. `$['a']['b'][0]` instead of `$.a.b[0]`).
   * Defaults to `true`.
   */
  rfc9535Paths?: boolean;

  /**
   * When `true`, also return a `jqPath` field with the equivalent jq
   * expression (e.g. `.a[0]`).  Only meaningful when `resultType` is
   * `'path'` or `'all'`.
   */
  includeJqPath?: boolean;
}

/**
 * A single result entry (used when `resultType` is `'all'`).
 */
export interface JSONPathFullResult {
  /** Absolute JSONPath string (RFC 9535 bracket form). */
  path: string;
  /** The matched value. */
  value: unknown;
  /** JSON Pointer string (RFC 6901). */
  pointer?: string;
  /** Parent object / array. */
  parent?: unknown;
  /** Property name or index used to reach this value. */
  parentProperty?: string;
  /** Equivalent jq expression (when `includeJqPath` is true). */
  jqPath?: string;
}

/**
 * Result of a JSONPath query.
 */
export interface JSONPathQueryResult {
  /** The query expression used. */
  path: string;
  /** Number of results found. */
  resultCount: number;
  /** The matched values (when `resultType` is `'value'`). */
  values: unknown[];
  /** Full results with metadata (when `resultType` is `'all'`). */
  fullResults?: JSONPathFullResult[];
  /** Error if the query was invalid. */
  error?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// jq path conversion
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert a JSONPath string (RFC 9535 bracket notation) to an equivalent
 * jq expression.
 *
 * Examples:
 *   `$['store']['book'][0]['first name']` → `.store.book[0]["first name"]`
 *   `$['a.b']`                           → `.["a.b"]`
 */
export function jsonPathToJq(jsonPath: string): string {
  // Remove leading `$`
  let expr = jsonPath.replace(/^\$/, '');

  // Replace bracket notation: ['key'] → .key  or  ["key"] → .["key"]
  // First handle dot notation that jsonpath-plus may have emitted
  // jsonpath-plus uses $['key'] or $['key'][0] style

  // Replace ['key'] with .key when key is a valid identifier
  // Otherwise keep bracket notation
  expr = expr.replace(/\['([^']*)'\]/g, (_match, key) => {
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      return `.${key}`;
    }
    // Use double-quoted bracket notation for jq
    return `["${key.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
  });

  // Replace ["key"] with .key when key is a valid identifier
  expr = expr.replace(/\["([^"]*)"\]/g, (_match, key) => {
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      return `.${key}`;
    }
    return `["${key.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
  });

  // Ensure leading dot
  if (!expr.startsWith('.')) {
    expr = `.${expr}`;
  }

  return expr;
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalisation helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalise a JSONPath expression to RFC 9535 bracket notation.
 *
 * Converts dot notation to bracket notation for non-identifier keys:
 *   `$.store.book[0].title` → `$['store']['book'][0]['title']`
 *   `$.a.b.c`               → `$['a']['b']['c']`
 *
 * This ensures consistent path output across queries.
 */
export function normaliseJsonPath(expr: string): string {
  // Already in bracket notation?  Return as-is.
  if (expr.match(/^\$[\[\']|^\$\./)) {
    // Convert dot notation to bracket notation
    let result = expr.replace(/^\$/, "$");
    // Replace .identifier with ['identifier']
    result = result.replace(/\.([A-Za-z_][A-Za-z0-9_]*)/g, "['$1']");
    return result;
  }
  return expr;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main query function
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Query a JSON value using a JSONPath expression.
 *
 * @param json    - The JSON value to query (parsed object, array, or primitive).
 * @param path    - The JSONPath expression (e.g. `$.store.book[*].title`).
 * @param options - Query configuration.
 * @returns A result object with matched values and metadata.
 */
export function queryJSONPath(
  json: unknown,
  path: string,
  options: JSONPathOptions = {},
): JSONPathQueryResult {
  const {
    resultType = 'value',
    flatten = false,
    wrap = true,
    parent = false,
    parentProperty: parentProp = false,
    preventEval = false,
    rfc9535Paths = true,
    includeJqPath = false,
  } = options;

  try {
    // Normalise the expression for RFC 9535 compliance
    const normalisedPath = rfc9535Paths ? normaliseJsonPath(path) : path;

    // Build options object — jsonpath-plus has complex union types, so we cast
    const jsonPathOpts: any = {
      json,
      path: normalisedPath,
      autostart: true,
      resultType,
      flatten,
      wrap,
      eval: preventEval ? false : 'safe',
    };

    if (parent) jsonPathOpts.parent = true;
    if (parentProp) jsonPathOpts.parentProperty = true;

    const results = JSONPath(jsonPathOpts);

    // jsonpath-plus returns undefined when json is null and path is '$'
    // Treat this as a single null result
    if (results === undefined) {
      return {
        path,
        resultCount: 1,
        values: [null],
      };
    }

    // Handle 'all' result type — jsonpath-plus returns an array of objects
    if (resultType === 'all' && Array.isArray(results)) {
      const fullResults: JSONPathFullResult[] = results.map((r: any) => {
        const entry: JSONPathFullResult = {
          path: r.path || '',
          value: r.value,
        };
        if (r.pointer !== undefined) entry.pointer = r.pointer;
        if (r.parent !== undefined) entry.parent = r.parent;
        if (r.parentProperty !== undefined) entry.parentProperty = r.parentProperty;
        if (includeJqPath) {
          entry.jqPath = jsonPathToJq(entry.path);
        }
        return entry;
      });

      return {
        path,
        resultCount: fullResults.length,
        values: fullResults.map(r => r.value),
        fullResults,
      };
    }

    // Handle 'path' result type — returns array of path strings
    if (resultType === 'path' && Array.isArray(results)) {
      const values = results.map(p => p as string);
      return {
        path,
        resultCount: values.length,
        values,
      };
    }

    // Handle 'pointer' result type — returns array of pointer strings
    if (resultType === 'pointer' && Array.isArray(results)) {
      const values = results.map(p => p as string);
      return {
        path,
        resultCount: values.length,
        values,
      };
    }

    // Handle 'parent' result type — returns array of parent objects
    if (resultType === 'parent' && Array.isArray(results)) {
      const values = results.map(p => p);
      return {
        path,
        resultCount: values.length,
        values,
      };
    }

    // Handle 'parentProperty' result type — returns array of property names
    if (resultType === 'parentProperty' && Array.isArray(results)) {
      const values = results.map(p => p);
      return {
        path,
        resultCount: values.length,
        values,
      };
    }

    // Default: 'value' result type
    const values = Array.isArray(results) ? results : [results];
    return {
      path,
      resultCount: values.length,
      values,
    };
  } catch (err) {
    return {
      path,
      resultCount: 0,
      values: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Convenience: jq syntax query
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert a jq expression to a JSONPath expression.
 *
 * Handles the common patterns:
 * - `.store.book[0].title` → `$['store']['book'][0]['title']`
 * - `.["first name"]` → `$['first name']`
 * - `.store.book[*].title` → `$['store']['book'][*]['title']`
 *
 * @param jqExpr - A jq expression (e.g. `.store.book[0].title`).
 * @returns A JSONPath expression string.
 */
export function jqToJSONPath(jqExpr: string): string {
  let expr = jqExpr;

  // Step 1: Replace .. with a placeholder so the .key replacement below
  // doesn't mangle recursive descent expressions.
  expr = expr.replace(/\.\./g, '\x00RD\x00');

  // Step 2: jq root `.` → JSONPath root `$`
  expr = expr.replace(/^\./, '$.');

  // Step 3: jq `.["key"]` → JSONPath `['key']`
  expr = expr.replace(/\["([^"]*)"\]/g, "['$1']");

  // Step 4: jq `.key` → JSONPath `['key']`
  expr = expr.replace(/\.([A-Za-z_][A-Za-z0-9_]*)/g, "['$1']");

  // Step 5: jq `.[0]` → JSONPath `[0]`
  expr = expr.replace(/\.\[/g, '[');

  // Step 6: jq `.[*]` → JSONPath `[*]`
  expr = expr.replace(/\.\[\*\]/g, '[*]');

  // Step 7: Restore recursive descent as `$..`
  expr = expr.replace(/\x00RD\x00/g, '$..');

  return expr;
}

/**
 * Query JSON using a jq expression (e.g. `.store.book[0].title`).
 *
 * Internally converts the jq expression to JSONPath and executes it.
 * This is a convenience wrapper — for complex jq queries, consider
 * using a dedicated jq-to-JSONPath converter.
 *
 * @param json  - The JSON value to query.
 * @param jqExpr - A jq expression (e.g. `.store.book[?(@.price > 10)]`).
 * @param options - Query configuration (passed through to `queryJSONPath`).
 * @returns A result object with matched values and metadata.
 */
export function queryWithJq(
  json: unknown,
  jqExpr: string,
  options: JSONPathOptions = {},
): JSONPathQueryResult {
  const jsonPathExpr = jqToJSONPath(jqExpr);
  return queryJSONPath(json, jsonPathExpr, options);
}
