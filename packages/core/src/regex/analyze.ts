/**
 * Regex analysis and human-readable explanation using regexp-tree.
 *
 * The JS engine validates the pattern first; regexp-tree then parses it into
 * an AST (with source locations), which is walked in source order to produce
 * one explained fragment per regex element. Joining every fragment gives back
 * the original pattern exactly.
 */

// regexp-tree is CommonJS. A namespace import works in every runtime we use
// (Node ESM, Vitest, Vite/Rollup): the module object is either the namespace
// itself or its `default` export.
import * as regexpTreeNs from 'regexp-tree';

type RegexpTree = typeof regexpTreeNs;
const regexpTree: RegexpTree =
  (regexpTreeNs as unknown as { default?: RegexpTree }).default ?? regexpTreeNs;

// ── Public types ────────────────────────────────────────────────────────────

export interface RegexComponent {
  /** The exact regex fragment from the source pattern. */
  fragment: string;
  /** What this fragment matches. */
  meaning: string;
}

export interface RegexExplanation {
  /** A human-readable description of what the regex does. */
  description: string;
  /** Breakdown of each component, in source order. */
  components: RegexComponent[];
}

export interface RegexAnalysis {
  /** Whether the pattern is valid. */
  valid: boolean;
  /** Error if invalid. */
  error?: string;
  /** Pattern source as normalized by the JS engine. */
  source?: string;
  /** Flags the pattern was analyzed with. */
  flags?: string;
  /** Human-readable explanation. */
  explanation?: RegexExplanation;
}

// ── regexp-tree AST (minimal subset, parsed with captureLocations) ──────────

interface Loc {
  start: { offset: number };
  end: { offset: number };
}

interface Node {
  type: string;
  loc?: Loc;
  // Char
  value?: string;
  kind?: string;
  codePoint?: number;
  // CharacterClass / Lookaround
  negative?: boolean;
  // Alternative
  expressions?: Node[];
  // Disjunction
  left?: Node | null;
  right?: Node | null;
  // Group
  capturing?: boolean;
  number?: number;
  name?: string;
  expression?: Node | null;
  // Repetition
  quantifier?: Node;
  // Quantifier
  greedy?: boolean;
  from?: number;
  to?: number;
  // Lookaround
  assertion?: Node | null;
  // Backreference
  reference?: number | string;
}

/** Flags regexp-tree understands; others don't affect parsing. */
const PARSER_FLAGS = 'imsuy';

// ── Main entry point ────────────────────────────────────────────────────────

export function analyzeRegex(pattern: string, flags = ''): RegexAnalysis {
  // Validate with the JS engine first (catches invalid flags, etc.)
  let jsRegex: RegExp;
  try {
    jsRegex = new RegExp(pattern, flags);
  } catch (err) {
    return {
      valid: false,
      flags,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  const result: RegexAnalysis = {
    valid: true,
    source: jsRegex.source,
    flags: jsRegex.flags,
  };

  if (pattern === '') {
    result.explanation = { description: buildDescription(pattern, []), components: [] };
    return result;
  }

  const { body, offsets } = escapeSlashes(pattern);
  let ast: Node;
  try {
    ast = regexpTree.parse('/' + body + '/' + parserFlags(jsRegex.flags), {
      captureLocations: true,
      allowGroupNameDuplicates: true,
    }) as unknown as Node;
  } catch (err) {
    // The engine accepts the pattern but regexp-tree can't parse it (e.g.
    // newer syntax). Still report it as valid, with a coarse explanation.
    const reason = err instanceof Error ? err.message : String(err);
    const components = [
      { fragment: pattern, meaning: `Pattern (detailed explanation unavailable: ${reason})` },
    ];
    result.explanation = { description: buildDescription(pattern, components), components };
    return result;
  }

  // Map a regexp-tree offset (into "/body/flags") to an offset in `pattern`.
  const toPattern = (offset: number) => offsets[offset - 1];
  const slice = (start: number, end: number) =>
    pattern.slice(toPattern(start), toPattern(end));

  const walker = new Walker(slice, jsRegex.flags);
  const rootBody = (ast as { body?: Node | null }).body;
  if (rootBody) walker.walk(rootBody);

  const components = mergeLiterals(walker.pieces);
  result.explanation = { description: buildDescription(pattern, components), components };
  return result;
}

/**
 * Escape unescaped forward slashes so the pattern can sit between /.../
 * delimiters, and record where each body position came from in the original
 * pattern (`offsets[i]` is the pattern index for body index `i`, plus one
 * trailing entry for the end).
 */
function escapeSlashes(pattern: string): { body: string; offsets: number[] } {
  let body = '';
  const offsets: number[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\' && i + 1 < pattern.length) {
      body += ch + pattern[i + 1];
      offsets.push(i, i + 1);
      i++;
    } else if (ch === '/') {
      // Both inserted characters map back to the single original "/".
      body += '\\/';
      offsets.push(i, i);
    } else {
      body += ch;
      offsets.push(i);
    }
  }
  offsets.push(pattern.length);
  return { body, offsets };
}

function parserFlags(flags: string): string {
  const out = new Set<string>();
  for (const f of flags) {
    if (PARSER_FLAGS.includes(f)) out.add(f);
    else if (f === 'v') out.add('u');
  }
  return [...out].join('');
}

// ── AST walk ────────────────────────────────────────────────────────────────

interface Piece extends RegexComponent {
  /** Decoded literal text; set only for literals that may be merged. */
  literal?: string;
}

class Walker {
  readonly pieces: Piece[] = [];

  constructor(
    private readonly slice: (start: number, end: number) => string,
    private readonly flags: string,
  ) {}

  walk(node: Node): void {
    switch (node.type) {
      case 'Alternative':
        for (const expr of node.expressions ?? []) this.walk(expr);
        break;

      case 'Disjunction':
        if (node.left) this.walk(node.left);
        this.push('|', 'Alternative (OR) - match either the left or the right side');
        if (node.right) this.walk(node.right);
        break;

      case 'Group': {
        let meaning: string;
        if (!node.capturing) meaning = 'Start of non-capturing group';
        else if (node.name !== undefined) {
          meaning = `Capturing group #${node.number} named "${node.name}"`;
        } else meaning = `Capturing group #${node.number}`;
        this.wrapped(node, node.expression ?? null, meaning, 'End of group');
        break;
      }

      case 'Assertion':
        this.assertion(node);
        break;

      case 'Repetition': {
        const expr = node.expression!;
        if (expr.type === 'Char' && expr.kind === 'simple') {
          // A quantified literal stays on its own so the quantifier applies
          // visibly to just that character.
          const text = literalText(expr);
          this.push(this.fragmentOf(expr), `Literal character "${text}"`);
        } else {
          this.walk(expr);
        }
        const q = node.quantifier!;
        // A lazy "?" suffix is outside the quantifier's own location but
        // inside the repetition's.
        const fragment = this.slice(q.loc!.start.offset, node.loc!.end.offset);
        this.push(fragment, quantifierMeaning(q, fragment));
        break;
      }

      case 'Char':
        this.char(node);
        break;

      case 'CharacterClass': {
        const fragment = this.fragmentOf(node);
        const inner = fragment.slice(node.negative ? 2 : 1, -1);
        let meaning: string;
        if (inner === '') {
          meaning = node.negative
            ? 'Any character, including line terminators'
            : 'Empty set: never matches';
        } else {
          meaning = node.negative
            ? `Any character NOT in the set: ${inner}`
            : `Any character in the set: ${inner}`;
        }
        this.push(fragment, meaning);
        break;
      }

      case 'Backreference': {
        const meaning =
          node.kind === 'name'
            ? `Backreference to group named "${node.reference}" (#${node.number})`
            : `Backreference to capturing group #${node.number}`;
        this.push(this.fragmentOf(node), meaning);
        break;
      }

      default:
        if (node.loc) {
          this.push(this.fragmentOf(node), `Regex element (${node.type})`);
        }
        break;
    }
  }

  private assertion(node: Node): void {
    switch (node.kind) {
      case '^':
        this.push('^', this.flags.includes('m') ? 'Start of line anchor' : 'Start of string anchor');
        return;
      case '$':
        this.push('$', this.flags.includes('m') ? 'End of line anchor' : 'End of string anchor');
        return;
      case '\\b':
        this.push('\\b', 'Word boundary');
        return;
      case '\\B':
        this.push('\\B', 'Not a word boundary');
        return;
      case 'Lookahead':
        this.wrapped(
          node,
          node.assertion ?? null,
          node.negative
            ? 'Negative lookahead: what follows must NOT match'
            : 'Positive lookahead: what follows must match, without consuming it',
          'End of lookahead',
        );
        return;
      case 'Lookbehind':
        this.wrapped(
          node,
          node.assertion ?? null,
          node.negative
            ? 'Negative lookbehind: what precedes must NOT match'
            : 'Positive lookbehind: what precedes must match',
          'End of lookbehind',
        );
        return;
      default:
        this.push(this.fragmentOf(node), `Assertion: ${node.kind}`);
    }
  }

  private char(node: Node): void {
    const fragment = this.fragmentOf(node);
    if (node.kind === 'simple') {
      const text = literalText(node);
      this.pieces.push({ fragment, meaning: `Literal character "${text}"`, literal: text });
      return;
    }
    if (node.kind === 'meta') {
      this.push(fragment, metaMeaning(fragment, this.flags));
      return;
    }
    const property = /^\\([pP])\{(.+)\}$/.exec(fragment);
    if (property) {
      this.push(
        fragment,
        property[1] === 'p'
          ? `Any character with Unicode property ${property[2]}`
          : `Any character without Unicode property ${property[2]}`,
      );
      return;
    }
    if (node.kind === 'control') {
      // regexp-tree doesn't compute code points for \cX; it's the letter mod 32.
      const letter = fragment.slice(2).toUpperCase();
      this.push(fragment, `Control character Ctrl+${letter} (${hex(letter.charCodeAt(0) % 32)})`);
      return;
    }
    const cp = typeof node.codePoint === 'number' && node.codePoint >= 0 ? node.codePoint : null;
    this.push(fragment, cp === null ? `Escaped character ${fragment}` : `Character ${describeCodePoint(cp)}`);
  }

  /** Group or lookaround: opening fragment, inner expression, closing ")". */
  private wrapped(node: Node, inner: Node | null, openMeaning: string, closeMeaning: string): void {
    const start = node.loc!.start.offset;
    const end = node.loc!.end.offset;
    const innerStart = inner?.loc ? inner.loc.start.offset : end - 1;
    this.push(this.slice(start, innerStart), openMeaning);
    if (inner) this.walk(inner);
    this.push(this.slice(end - 1, end), closeMeaning);
  }

  private fragmentOf(node: Node): string {
    return this.slice(node.loc!.start.offset, node.loc!.end.offset);
  }

  private push(fragment: string, meaning: string): void {
    this.pieces.push({ fragment, meaning });
  }
}

// ── Formatting helpers ──────────────────────────────────────────────────────

function literalText(node: Node): string {
  return typeof node.codePoint === 'number' && node.codePoint >= 0
    ? String.fromCodePoint(node.codePoint)
    : (node.value ?? '');
}

function hex(cp: number): string {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}

function describeCodePoint(cp: number): string {
  const printable = cp > 0x20 && cp !== 0x7f && !(cp >= 0x80 && cp <= 0x9f);
  return printable ? `"${String.fromCodePoint(cp)}" (${hex(cp)})` : hex(cp);
}

function quantifierMeaning(q: Node, fragment: string): string {
  let times: string;
  if (q.kind === '*') times = '0 or more times';
  else if (q.kind === '+') times = '1 or more times';
  else if (q.kind === '?') times = 'optionally (0 or 1 time)';
  else if (q.kind === 'Range') {
    const from = q.from ?? 0;
    if (q.to === undefined) times = `at least ${from} time${from === 1 ? '' : 's'}`;
    else if (q.to === from) times = `exactly ${from} time${from === 1 ? '' : 's'}`;
    else times = `between ${from} and ${q.to} times`;
  } else {
    times = `as specified by ${fragment}`;
  }
  const mode = q.greedy === false ? 'lazy: as few as possible' : 'greedy: as many as possible';
  return `Repeat the previous element ${times} (${mode})`;
}

function metaMeaning(fragment: string, flags: string): string {
  switch (fragment) {
    case '\\d':
      return 'Any digit (0-9)';
    case '\\D':
      return 'Any non-digit character';
    case '\\w':
      return 'Any word character (letter, digit or underscore)';
    case '\\W':
      return 'Any non-word character';
    case '\\s':
      return 'Any whitespace character';
    case '\\S':
      return 'Any non-whitespace character';
    case '.':
      return flags.includes('s') ? 'Any character' : 'Any character except line terminators';
    case '\\n':
      return 'Line feed (newline)';
    case '\\r':
      return 'Carriage return';
    case '\\t':
      return 'Tab';
    case '\\v':
      return 'Vertical tab';
    case '\\f':
      return 'Form feed';
    default:
      return `Special character ${fragment}`;
  }
}

// ── Merge adjacent literals ─────────────────────────────────────────────────

function mergeLiterals(pieces: Piece[]): RegexComponent[] {
  const out: Piece[] = [];
  for (const piece of pieces) {
    const prev = out[out.length - 1];
    if (piece.literal !== undefined && prev?.literal !== undefined) {
      prev.fragment += piece.fragment;
      prev.literal += piece.literal;
    } else {
      out.push({ ...piece });
    }
  }
  return out.map(({ fragment, meaning, literal }) => {
    if (literal !== undefined && [...literal].length > 1) {
      return { fragment, meaning: `Literal text "${literal}"` };
    }
    return { fragment, meaning };
  });
}

// ── Description builder ─────────────────────────────────────────────────────

function buildDescription(pattern: string, components: RegexComponent[]): string {
  if (components.length === 0) {
    return 'Empty pattern: matches the empty string at every position.';
  }
  const steps = components.map(c => c.meaning.charAt(0).toLowerCase() + c.meaning.slice(1));
  return `/${pattern}/ matches: ${steps.join('; ')}.`;
}
