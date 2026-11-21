/**
 * Path helpers for the JSON tree viewer.
 *
 * A node's location is kept as a list of segments (object keys and array
 * indices) and rendered on demand as a JSONPath (RFC 9535 style) or a jq path.
 */

export type PathSegment = string | number;

/** Member names that can use shorthand (`$.name` / `.name`) in both syntaxes. */
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Escape a member name for a single-quoted RFC 9535 string literal.
 */
function escapeSingleQuoted(name: string): string {
  let out = '';
  for (const ch of name) {
    const code = ch.charCodeAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === "'") out += "\\'";
    else if (ch === '\b') out += '\\b';
    else if (ch === '\f') out += '\\f';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (code < 0x20) out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += ch;
  }
  return out;
}

/**
 * Render segments as a JSONPath expression.
 * e.g. ['store', 'book', 0, 'first name'] -> "$.store.book[0]['first name']"
 */
export function toJsonPath(segments: readonly PathSegment[]): string {
  let path = '$';
  for (const segment of segments) {
    if (typeof segment === 'number') {
      path += `[${segment}]`;
    } else if (IDENTIFIER.test(segment)) {
      path += `.${segment}`;
    } else {
      path += `['${escapeSingleQuoted(segment)}']`;
    }
  }
  return path;
}

/**
 * Render segments as a jq path expression.
 * e.g. ['store', 'book', 0, 'first name'] -> '.store.book[0]["first name"]'
 */
export function toJq(segments: readonly PathSegment[]): string {
  if (segments.length === 0) return '.';
  let path = '';
  for (const segment of segments) {
    if (typeof segment === 'number') {
      path += `[${segment}]`;
    } else if (IDENTIFIER.test(segment)) {
      path += `.${segment}`;
    } else {
      path += `[${JSON.stringify(segment)}]`;
    }
  }
  // jq needs a leading `.` before a bracket suffix at the root: `.[0]`, `.["a b"]`.
  return path.startsWith('[') ? `.${path}` : path;
}

/**
 * Collect the JSONPath of every container (object or array) in a value,
 * including the root. Used for "Expand All" style operations.
 */
export function collectContainerPaths(
  value: unknown,
  segments: PathSegment[] = [],
  out: Set<string> = new Set(),
): Set<string> {
  if (value === null || typeof value !== 'object') return out;
  out.add(toJsonPath(segments));
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectContainerPaths(item, [...segments, index], out);
    });
  } else {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      collectContainerPaths(item, [...segments, key], out);
    }
  }
  return out;
}
