/**
 * Regex analysis and human-readable explanation using regexp-tree.
 *
 * regexp-tree is a CJS package. We load it via createRequire so that
 * ESM consumers (vitest, Node 22) can use it without interop errors.
 */

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const regexpTree = require('regexp-tree') as typeof import('regexp-tree');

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

// ── regexp-tree AST types (minimal subset) ──────────────────────────────────

interface AstNode {
  type: string;
  [key: string]: unknown;
}

interface RegExpNode extends AstNode {
  type: 'RegExp';
  body: AstNode | null;
  flags: string;
}

interface AlternativeNode extends AstNode {
  type: 'Alternative';
  expressions: AstNode[];
}

interface DisjunctionNode extends AstNode {
  type: 'Disjunction';
  left: AstNode;
  right: AstNode;
}

interface GroupNode extends AstNode {
  type: 'Group';
  capturing: boolean;
  name?: string;
  nameRaw?: string;
  number?: number;
  expression: AstNode | null;
}

interface RepetitionNode extends AstNode {
  type: 'Repetition';
  expression: AstNode;
  quantifier: QuantifierNode;
}

interface QuantifierNode extends AstNode {
  type: 'Quantifier';
  kind: string;
  greedy: boolean;
  from?: number;
  to?: number;
}

interface CharNode extends AstNode {
  type: 'Char';
  value: string;
  kind: string;
  symbol?: string;
  codePoint?: number | null;
  escaped?: boolean;
}

interface CharacterClassNode extends AstNode {
  type: 'CharacterClass';
  expressions: AstNode[];
  negative?: boolean;
}

interface ClassRangeNode extends AstNode {
  type: 'ClassRange';
  from: CharNode;
  to: CharNode;
}

interface AssertionNode extends AstNode {
  type: 'Assertion';
  kind: string;
  negative?: boolean;
  assertion?: AstNode;
}

interface BackreferenceNode extends AstNode {
  type: 'Backreference';
  kind: string;
  reference?: number;
  name?: string;
}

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

  // Escape the pattern for regexp-tree.parse (which expects /pattern/flags)
  const escapedPattern = escapeForRegexpTree(pattern);

  // Parse with regexp-tree - pass the full regex literal including flags
  // Use string concatenation (not template literals) to avoid escape processing
  let ast: RegExpNode;
  try {
    ast = regexpTree.parse('/' + escapedPattern + '/' + flags);
  } catch (err) {
    return {
      valid: false,
      flags,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  // Use regexp-tree's generate to get the normalized pattern for fragment
  // reconstruction. This ensures fragments match what regexp-tree produces.
  const normalizedPattern = getPatternFromAst(ast);

  // Extract components from the AST
  const components: RegexComponent[] = [];
  const groupCounter = { value: 0 };

  if (ast.body) {
    walk(ast.body, components, groupCounter, ast.flags, normalizedPattern);
  }

  // Merge adjacent literal characters
  const merged = mergeLiterals(components);
  const description = buildDescription(pattern, merged);

  return {
    valid: true,
    source: jsRegex.source,
    flags: jsRegex.flags,
    explanation: {
      description,
      components: merged,
    },
  };
}

/**
 * Escape a regex pattern so it can be safely placed between /.../ delimiters.
 * Only forward slashes need escaping (they would otherwise close the literal).
 * Backslashes are preserved as-is since regexp-tree parses them natively.
 */
function escapeForRegexpTree(pattern: string): string {
  return pattern.replace(/\//g, '\\/');
}

/**
 * Extract the pattern string from a regexp-tree AST.
 */
function getPatternFromAst(ast: RegExpNode): string {
  const generated = regexpTree.generate(ast);
  // generated is like "/pattern/flags" — strip delimiters and flags
  const match = /^\/(.+)\/([gimsuyv]*)$/.exec(generated);
  if (match) return match[1];
  return '';
}

// ── Component extraction from AST ───────────────────────────────────────────

function walk(
  node: AstNode,
  components: RegexComponent[],
  groupCounter: { value: number },
  flags: string,
  source: string,
): void {
  if (!node || typeof node !== 'object') return;

  switch (node.type) {
    case 'Alternative': {
      for (const expr of (node as AlternativeNode).expressions) {
        walk(expr, components, groupCounter, flags, source);
      }
      break;
    }

    case 'Disjunction': {
      const disj = node as DisjunctionNode;
      walk(disj.left, components, groupCounter, flags, source);
      components.push({
        fragment: '|',
        meaning: 'Alternative (OR) - match either the left or the right side',
      });
      walk(disj.right, components, groupCounter, flags, source);
      break;
    }

    case 'Group': {
      const grp = node as GroupNode;
      if (grp.capturing) {
        if (grp.nameRaw) {
          groupCounter.value++;
          components.push({
            fragment: `(?<${grp.nameRaw}>`,
            meaning: `Capturing group #${groupCounter.value} named "${grp.nameRaw}"`,
          });
        } else {
          groupCounter.value++;
          components.push({
            fragment: '(',
            meaning: `Capturing group #${groupCounter.value}`,
          });
        }
      } else {
        components.push({
          fragment: '(?:',
          meaning: 'Start of non-capturing group',
        });
      }
      if (grp.expression) {
        walk(grp.expression, components, groupCounter, flags, source);
      }
      if (grp.capturing || !grp.nameRaw) {
        components.push({ fragment: ')', meaning: 'End of group' });
      } else {
        components.push({ fragment: ')', meaning: 'End of named group' });
      }
      break;
    }

    case 'Repetition': {
      const rep = node as RepetitionNode;
      walk(rep.expression, components, groupCounter, flags, source);
      components.push({
        fragment: formatQuantifier(rep.quantifier),
        meaning: formatQuantifierMeaning(rep.quantifier),
      });
      break;
    }

    case 'Char': {
      const ch = node as CharNode;
      if (ch.escaped) {
        // Escaped metacharacter like \. \[ etc.
        const escapedChar = ch.symbol ?? ch.value;
        components.push({
          fragment: `\\${escapedChar}`,
          meaning: `Literal character "${escapedChar}"`,
        });
      } else if (ch.kind === 'meta') {
        // Meta character like \d, \w, \s, .
        const meaning = getMetaCharMeaning(ch, flags);
        components.push({ fragment: ch.symbol ?? ch.value, meaning });
      } else {
        // Plain literal character
        components.push({
          fragment: ch.value,
          meaning: `Literal character "${ch.value}"`,
        });
      }
      break;
    }

    case 'CharacterClass': {
      const cc = node as CharacterClassNode;
      const negative = cc.negative;
      const body = formatCharacterClass(cc);
      const meaning = negative
        ? `Any character NOT in the set: ${body}`
        : `Any character in the set: ${body}`;
      // Find the fragment by scanning the source, tracking position
      const fragment = findCharacterClassFragment(source, cc);
      components.push({ fragment, meaning });
      break;
    }

    case 'Assertion': {
      const asrt = node as AssertionNode;
      if (asrt.kind === '^') {
        components.push({
          fragment: '^',
          meaning: flags.includes('m')
            ? 'Start of line anchor'
            : 'Start of string anchor',
        });
      } else if (asrt.kind === '$') {
        components.push({
          fragment: '$',
          meaning: flags.includes('m')
            ? 'End of line anchor'
            : 'End of string anchor',
        });
      } else if (asrt.kind === 'Lookahead') {
        if (asrt.negative) {
          components.push({
            fragment: '(?!',
            meaning: 'Negative lookahead: what follows must NOT match',
          });
        } else {
          components.push({
            fragment: '(?=',
            meaning: 'Positive lookahead: what follows must match, without consuming it',
          });
        }
        if (asrt.assertion) {
          walk(asrt.assertion, components, groupCounter, flags, source);
        }
        components.push({ fragment: ')', meaning: 'End of lookahead' });
      } else if (asrt.kind === 'Lookbehind') {
        if (asrt.negative) {
          components.push({
            fragment: '(?<!',
            meaning: 'Negative lookbehind: what precedes must NOT match',
          });
        } else {
          components.push({
            fragment: '(?<=',
            meaning: 'Positive lookbehind: what precedes must match',
          });
        }
        if (asrt.assertion) {
          walk(asrt.assertion, components, groupCounter, flags, source);
        }
        components.push({ fragment: ')', meaning: 'End of lookbehind' });
      } else if (asrt.kind === 'Boundary') {
        components.push({
          fragment: '\\b',
          meaning: 'Word boundary',
        });
      } else if (asrt.kind === 'NotBoundary') {
        components.push({
          fragment: '\\B',
          meaning: 'Not a word boundary',
        });
      } else {
        components.push({
          fragment: asrt.kind,
          meaning: `Assertion: ${asrt.kind}`,
        });
      }
      break;
    }

    case 'Backreference': {
      const br = node as BackreferenceNode;
      if (br.reference !== undefined) {
        components.push({
          fragment: `\\${br.reference}`,
          meaning: `Backreference to capturing group #${br.reference}`,
        });
      } else if (br.name) {
        components.push({
          fragment: `\\k<${br.name}>`,
          meaning: `Backreference to group named "${br.name}"`,
        });
      }
      break;
    }

    default:
      // Unknown node type — skip
      break;
  }
}

// ── Formatting helpers ──────────────────────────────────────────────────────

function formatQuantifier(q: QuantifierNode): string {
  let result = '';
  if (q.kind === '*') result = '*';
  else if (q.kind === '+') result = '+';
  else if (q.kind === '?') result = '?';
  else if (q.kind === 'Range') {
    if (q.to !== undefined && q.to !== q.from) {
      result = `{${q.from},${q.to}}`;
    } else {
      result = `{${q.from}}`;
    }
  }
  return result + (q.greedy ? '' : '?');
}

function formatQuantifierMeaning(q: QuantifierNode): string {
  let times: string;
  if (q.kind === '*') times = '0 or more times';
  else if (q.kind === '+') times = '1 or more times';
  else if (q.kind === '?') times = 'optionally (0 or 1 time)';
  else if (q.kind === 'Range') {
    if (q.to !== undefined && q.to !== q.from) {
      times = `between ${q.from} and ${q.to} times`;
    } else {
      times = `exactly ${q.from} time${q.from === 1 ? '' : 's'}`;
    }
  } else {
    times = 'repeated';
  }
  const mode = q.greedy ? 'greedy: as many as possible' : 'lazy: as few as possible';
  return `Repeat the previous element ${times} (${mode})`;
}

function getMetaCharMeaning(ch: CharNode, flags: string): string {
  const sym = ch.symbol ?? ch.value;
  switch (sym) {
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
      return flags.includes('s')
        ? 'Any character'
        : 'Any character except line terminators';
    default:
      return `Meta character: ${sym}`;
  }
}

function formatCharacterClass(cc: CharacterClassNode): string {
  const parts: string[] = [];
  for (const expr of cc.expressions) {
    if (expr.type === 'ClassRange') {
      const range = expr as ClassRangeNode;
      parts.push(`${range.from.value}-${range.to.value}`);
    } else if (expr.type === 'Char') {
      const ch = expr as CharNode;
      parts.push(ch.value);
    } else {
      parts.push(String(expr));
    }
  }
  return parts.join('');
}

/**
 * Find the original fragment for a character class by scanning the source
 * pattern, tracking which occurrence we're on.
 */
function findCharacterClassFragment(
  source: string,
  cc: CharacterClassNode,
): string {
  const neg = cc.negative;
  const open = neg ? '[^' : '[';

  // Find all character class start positions
  const positions: number[] = [];
  let idx = 0;
  while (idx < source.length) {
    if (source[idx] === '[') {
      // Check if it's [^ or just [
      if (source[idx + 1] === '^') {
        positions.push(idx);
        idx += 2;
      } else {
        positions.push(idx);
        idx += 1;
      }
    } else if (source[idx] === '\\') {
      idx += 2;
    } else {
      idx++;
    }
  }

  // Use the last character class position (regexp-tree processes them in order)
  // Actually, we need to track which one we're on. Since we walk the AST in
  // source order, each call to findCharacterClassFragment should get the next
  // character class. We use a module-level counter.
  const pos = positions[findCharacterClassFragment.counter] ?? positions[0];
  if (pos === undefined) return neg ? '[^...]' : '[...]';

  // Find the closing ]
  let j = pos + open.length;
  while (j < source.length) {
    if (source[j] === '\\') {
      j += 2;
      continue;
    }
    if (source[j] === ']') {
      findCharacterClassFragment.counter++;
      return source.slice(pos, j + 1);
    }
    j++;
  }
  findCharacterClassFragment.counter++;
  return neg ? '[^...]' : '[...]';
}
// Reset counter for each analysis
findCharacterClassFragment.counter = 0;

// ── Merge adjacent literals ─────────────────────────────────────────────────

interface MergedItem {
  fragment: string;
  meaning: string;
  /** Decoded text (without escape sequences) for building the meaning. */
  decoded?: string;
  open: boolean;
}

/**
 * Check if a component represents a literal character (not a regex operator).
 */
function isLiteralComponent(comp: RegexComponent): boolean {
  // Plain single character
  if (comp.fragment.length === 1) {
    return !/^[\\^$*+?{}()|[\]\/]$/.test(comp.fragment);
  }
  // Escaped metacharacter like \. \[ etc.
  if (/^\\[.\\^$*+?{}()|[\]\/]$/.test(comp.fragment)) {
    return true;
  }
  return false;
}

/**
 * Decode an escaped fragment to get the actual literal text.
 * E.g. "\\." -> "."
 */
function decodeFragment(fragment: string): string {
  // Handle escaped metacharacters
  if (/^\\[.\\^$*+?{}()|[\]\/]$/.test(fragment)) {
    return fragment[1];
  }
  return fragment;
}

function mergeLiterals(components: RegexComponent[]): RegexComponent[] {
  const merged: MergedItem[] = [];

  for (const comp of components) {
    const isLit = isLiteralComponent(comp);

    const prev = merged[merged.length - 1];
    const nextComp = components[components.indexOf(comp) + 1];
    const nextIsQuantifier =
      nextComp &&
      (nextComp.meaning.includes('Repeat the previous') ||
        /^[*+?]$/.test(nextComp.fragment) ||
        /^\{/.test(nextComp.fragment));

    if (isLit && prev && prev.open && !nextIsQuantifier) {
      prev.fragment += comp.fragment;
      prev.decoded = (prev.decoded ?? '') + decodeFragment(comp.fragment);
    } else {
      merged.push({
        ...comp,
        decoded: isLit ? decodeFragment(comp.fragment) : undefined,
        open: isLit && !nextIsQuantifier,
      });
    }
  }

  return merged.map(({ fragment, meaning, decoded }) => {
    if (decoded && decoded.length > 1) {
      return {
        fragment,
        meaning: `Literal text "${decoded}"`,
      };
    }
    return { fragment, meaning };
  });
}

// ── Description builder ─────────────────────────────────────────────────────

function buildDescription(pattern: string, components: RegexComponent[]): string {
  if (components.length === 0) {
    return 'Empty pattern: matches the empty string at every position.';
  }
  const steps = components.map(
    c => c.meaning.charAt(0).toLowerCase() + c.meaning.slice(1),
  );
  return `/${pattern}/ matches: ${steps.join('; ')}.`;
}
