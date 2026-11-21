/**
 * JSONPath query execution (RFC 9535-aligned).
 */

import { JSONPath } from 'jsonpath-plus';

export interface JSONPathOptions {
  /** Whether to use result paths (RFC 9535 style). */
  usePathResults?: boolean;
  /** Whether to wrap results in an array. */
  wrap?: boolean;
  /** Result type: 'value' for values only, 'all' for values + paths. */
  resultType?: 'value' | 'all';
}

export interface JSONPathQueryResult {
  /** The query path used. */
  path: string;
  /** Number of results found. */
  resultCount: number;
  /** The matched values. */
  values: unknown[];
  /** Full results with paths (if resultType is 'all'). */
  fullResults?: Array<{ path: string; value: unknown }>;
  /** Error if the query was invalid. */
  error?: string;
}

/**
 * Query JSON using JSONPath with RFC 9535-aligned options.
 */
export function queryJSONPath(
  json: unknown,
  path: string,
  options: JSONPathOptions = {},
): JSONPathQueryResult {
  const {
    usePathResults = true,
    wrap = false,
    resultType = 'value',
  } = options;

  try {
    const jsonPathOpts = {
      json: json as null | boolean | number | string | object | Array<any>,
      path,
      autostart: true as const,
      resultType: resultType as 'value' | 'all',
      wrap: wrap || resultType === 'all',
    };

    const results = JSONPath(jsonPathOpts);

    if (resultType === 'all' && Array.isArray(results)) {
      const fullResults = results.map((r: any) => ({
        path: r.path || '',
        value: r.value,
      }));
      return {
        path,
        resultCount: fullResults.length,
        values: fullResults.map(r => r.value),
        fullResults,
      };
    }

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
