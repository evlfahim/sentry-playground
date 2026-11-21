/**
 * JSON parsing with validation and error reporting.
 */

export interface JSONParseResult {
  /** Whether parsing succeeded. */
  valid: boolean;
  /** The parsed JSON value (null, boolean, number, string, array, or object). */
  value: unknown;
  /** Error message if parsing failed. */
  error?: string;
  /** Number of characters parsed. */
  bytesParsed: number;
  /** Whether the JSON is pretty-printed (has newlines/indentation). */
  prettyPrinted: boolean;
}

/**
 * Parse a JSON string with validation.
 */
export function parseJSON(input: string): JSONParseResult {
  if (!input || input.trim().length === 0) {
    return {
      valid: false,
      value: null,
      error: 'Empty input',
      bytesParsed: 0,
      prettyPrinted: false,
    };
  }

  const prettyPrinted = input.includes('\n') || /\r\n|\r|\n/.test(input);

  try {
    const value = JSON.parse(input);
    return {
      valid: true,
      value,
      bytesParsed: input.length,
      prettyPrinted,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Extract line/column from error if available
    const lineColMatch = message.match(/position\s+(\d+)/i);
    let errorDetail = message;
    if (lineColMatch) {
      const pos = parseInt(lineColMatch[1], 10);
      const before = input.slice(0, pos);
      const line = (before.match(/\n/g) || []).length + 1;
      const col = pos - before.lastIndexOf('\n');
      errorDetail = `${message} (line ${line}, column ${col})`;
    }

    return {
      valid: false,
      value: null,
      error: errorDetail,
      bytesParsed: input.length,
      prettyPrinted,
    };
  }
}

/**
 * Stringify JSON with configurable indentation.
 */
export function stringifyJSON(value: unknown, indent: number | string = 2): string {
  return JSON.stringify(value, null, indent);
}
