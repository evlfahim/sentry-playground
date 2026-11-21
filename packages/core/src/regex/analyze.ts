/**
 * Regex analysis and human-readable explanation.
 *
 * Validation is delegated to the JS engine (`new RegExp`), so only patterns
 * the engine accepts are explained. The explanation itself comes from a small
 * dependency-free tokenizer: every component's `fragment` is an exact slice of
 * the source pattern, so concatenating all fragments reproduces the pattern.
 */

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
  /** Pattern source as normalized by the JS engine (e.g. "(?:)" for an empty pattern). */
  source?: string;
  /** Flags the pattern was analyzed with. */
  flags?: string;
  /** Human-readable explanation. */
  explanation?: RegexExplanation;
}

type ItemType = 'literal' | 'quantifier' | 'other';

interface Item {
  type: ItemType;
  fragment: string;
  meaning: string;
  /** Decoded literal text (only for literal items). */
  text?: string;
}

const CLASS_ESCAPES: Record<string, string> = {
  d: 'Any digit (0-9)',
  D: 'Any non-digit character',
  w: 'Any word character (letter, digit or underscore)',
  W: 'Any non-word character',
  s: 'Any whitespace character',
  S: 'Any non-whitespace character',
};

const CONTROL_ESCAPES: Record<string, string> = {
  n: 'Newline character',
  r: 'Carriage return character',
  t: 'Tab character',
  f: 'Form feed character',
  v: 'Vertical tab character',
};

/**
 * Analyze a regex pattern and generate a human-readable explanation.
 */
export function analyzeRegex(pattern: string, flags = ''): RegexAnalysis {
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, flags);
  } catch (err) {
    return {
      valid: false,
      flags,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  const components = mergeLiterals(tokenize(pattern, regex.flags));
  return {
    valid: true,
    source: regex.source,
    flags: regex.flags,
    explanation: {
      description: describe(pattern, components),
      components,
    },
  };
}

/**
 * Split an already-validated pattern into explained items.
 */
function tokenize(pattern: string, flags: string): Item[] {
  const items: Item[] = [];
  const unicode = flags.includes('u') || flags.includes('v');
  const multiline = flags.includes('m');
  const dotAll = flags.includes('s');
  let groupCount = 0;
  let i = 0;

  const push = (type: ItemType, length: number, meaning: string, text?: string) => {
    items.push({ type, fragment: pattern.slice(i, i + length), meaning, text });
    i += length;
  };

  while (i < pattern.length) {
    const ch = pattern[i];

    if (ch === '\\') {
      const esc = readEscape(pattern, i, unicode);
      push(esc.text !== undefined ? 'literal' : 'other', esc.length, esc.meaning, esc.text);
      continue;
    }

    if (ch === '[') {
      const end = findClassEnd(pattern, i);
      const negative = pattern[i + 1] === '^';
      const body = pattern.slice(i + (negative ? 2 : 1), end);
      let meaning: string;
      if (body.length === 0) {
        meaning = negative ? 'Any character, including line terminators' : 'Empty set (never matches)';
      } else {
        meaning = negative ? `Any character NOT in the set: ${body}` : `Any character in the set: ${body}`;
      }
      push('other', end + 1 - i, meaning);
      continue;
    }

    if (ch === '(') {
      const rest = pattern.slice(i);
      if (rest.startsWith('(?:')) {
        push('other', 3, 'Start of non-capturing group');
      } else if (rest.startsWith('(?=')) {
        push('other', 3, 'Positive lookahead: what follows must match, without consuming it');
      } else if (rest.startsWith('(?!')) {
        push('other', 3, 'Negative lookahead: what follows must NOT match');
      } else if (rest.startsWith('(?<=')) {
        push('other', 4, 'Positive lookbehind: what precedes must match');
      } else if (rest.startsWith('(?<!')) {
        push('other', 4, 'Negative lookbehind: what precedes must NOT match');
      } else if (rest.startsWith('(?<')) {
        const close = rest.indexOf('>');
        groupCount++;
        push('other', close + 1, `Capturing group #${groupCount} named "${rest.slice(3, close)}"`);
      } else if (rest.startsWith('(?')) {
        const modifiers = /^\(\?([a-z]*)(?:-([a-z]*))?:/.exec(rest);
        const length = modifiers ? modifiers[0].length : 2;
        push('other', length, 'Start of non-capturing group with modified flags');
      } else {
        groupCount++;
        push('other', 1, `Capturing group #${groupCount}`);
      }
      continue;
    }

    if (ch === ')') {
      push('other', 1, 'End of group');
      continue;
    }

    if (ch === '|') {
      push('other', 1, 'Alternative (OR) - match either the left or the right side');
      continue;
    }

    if (ch === '^') {
      push('other', 1, multiline ? 'Start of line anchor' : 'Start of string anchor');
      continue;
    }

    if (ch === '$') {
      push('other', 1, multiline ? 'End of line anchor' : 'End of string anchor');
      continue;
    }

    if (ch === '.') {
      push('other', 1, dotAll ? 'Any character' : 'Any character except line terminators');
      continue;
    }

    const quantifier = readQuantifier(pattern, i);
    if (quantifier) {
      push('quantifier', quantifier.length, quantifier.meaning);
      continue;
    }

    // Plain literal; take a full code point so astral characters stay intact.
    const literal = String.fromCodePoint(pattern.codePointAt(i)!);
    push('literal', literal.length, '', literal);
  }

  return items;
}

/**
 * Read an escape sequence starting at `start` (which points at the backslash).
 * Returns `text` only when the escape stands for a plain literal character.
 */
function readEscape(
  pattern: string,
  start: number,
  unicode: boolean,
): { length: number; meaning: string; text?: string } {
  const c = pattern[start + 1];
  const rest = pattern.slice(start + 1);

  if (c in CLASS_ESCAPES) return { length: 2, meaning: CLASS_ESCAPES[c] };
  if (c in CONTROL_ESCAPES) return { length: 2, meaning: CONTROL_ESCAPES[c] };
  if (c === 'b') return { length: 2, meaning: 'Word boundary' };
  if (c === 'B') return { length: 2, meaning: 'Not a word boundary' };

  if (c === '0' && !/[0-9]/.test(pattern[start + 2] ?? '')) {
    return { length: 2, meaning: 'Null character' };
  }

  const backref = /^[1-9][0-9]*/.exec(rest);
  if (backref) {
    return { length: 1 + backref[0].length, meaning: `Backreference to capturing group #${backref[0]}` };
  }

  const namedRef = /^k<([^>]+)>/.exec(rest);
  if (namedRef) {
    return { length: 1 + namedRef[0].length, meaning: `Backreference to group named "${namedRef[1]}"` };
  }

  const hex = /^x([0-9a-fA-F]{2})/.exec(rest);
  if (hex) {
    return { length: 4, meaning: `Character with hex code 0x${hex[1].toUpperCase()}` };
  }

  const codePoint = /^u\{([0-9a-fA-F]+)\}/.exec(rest);
  if (unicode && codePoint) {
    return { length: 1 + codePoint[0].length, meaning: `Unicode character U+${codePoint[1].toUpperCase()}` };
  }

  const unit = /^u([0-9a-fA-F]{4})/.exec(rest);
  if (unit) {
    return { length: 6, meaning: `Unicode character U+${unit[1].toUpperCase()}` };
  }

  const control = /^c([a-zA-Z])/.exec(rest);
  if (control) {
    return { length: 3, meaning: `Control character Ctrl-${control[1].toUpperCase()}` };
  }

  const property = /^([pP])\{([^}]+)\}/.exec(rest);
  if (unicode && property) {
    const negated = property[1] === 'P';
    return {
      length: 1 + property[0].length,
      meaning: `Any character ${negated ? 'without' : 'with'} Unicode property ${property[2]}`,
    };
  }

  // Identity escape such as \. or \/ : a literal character.
  const literal = String.fromCodePoint(pattern.codePointAt(start + 1)!);
  return { length: 1 + literal.length, meaning: '', text: literal };
}

/**
 * Find the index of the `]` closing the character class opened at `start`.
 * In JS, a `]` directly after `[` or `[^` closes the class (empty class).
 */
function findClassEnd(pattern: string, start: number): number {
  let j = start + 1;
  if (pattern[j] === '^') j++;
  while (j < pattern.length && pattern[j] !== ']') {
    j += pattern[j] === '\\' ? 2 : 1;
  }
  return Math.min(j, pattern.length - 1);
}

/**
 * Read a quantifier (`*`, `+`, `?`, `{n}`, `{n,}`, `{n,m}`, each optionally lazy).
 * Returns null when the text at `start` is not a quantifier (e.g. a literal `{`).
 */
function readQuantifier(pattern: string, start: number): { length: number; meaning: string } | null {
  const match = /^(?:([*+?])|\{(\d+)(?:(,)(\d*))?\})(\?)?/.exec(pattern.slice(start));
  if (!match) return null;

  const [whole, symbol, min, comma, max, lazy] = match;
  let times: string;
  if (symbol === '*') times = '0 or more times';
  else if (symbol === '+') times = '1 or more times';
  else if (symbol === '?') times = 'optionally (0 or 1 time)';
  else if (!comma) times = `exactly ${min} time${min === '1' ? '' : 's'}`;
  else if (max === '') times = `${min} or more times`;
  else times = `between ${min} and ${max} times`;

  const mode = lazy ? 'lazy: as few as possible' : 'greedy: as many as possible';
  return { length: whole.length, meaning: `Repeat the previous element ${times} (${mode})` };
}

/**
 * Merge runs of adjacent literal characters into one component. A literal
 * directly followed by a quantifier stays separate, since only it repeats.
 */
function mergeLiterals(items: Item[]): RegexComponent[] {
  const merged: Array<Item & { open: boolean }> = [];

  for (let k = 0; k < items.length; k++) {
    const item = items[k];
    const quantified = items[k + 1]?.type === 'quantifier';
    const prev = merged[merged.length - 1];

    if (item.type === 'literal' && prev?.type === 'literal' && prev.open && !quantified) {
      prev.fragment += item.fragment;
      prev.text = prev.text! + item.text!;
    } else {
      merged.push({ ...item, open: item.type === 'literal' && !quantified });
    }
  }

  return merged.map(({ type, fragment, meaning, text }) => ({
    fragment,
    meaning:
      type === 'literal'
        ? [...text!].length === 1
          ? `Literal character "${text}"`
          : `Literal text "${text}"`
        : meaning,
  }));
}

/**
 * Generate a one-line description of the regex from its components.
 */
function describe(pattern: string, components: RegexComponent[]): string {
  if (components.length === 0) {
    return 'Empty pattern: matches the empty string at every position.';
  }
  const steps = components.map(c => c.meaning.charAt(0).toLowerCase() + c.meaning.slice(1));
  return `/${pattern}/ matches: ${steps.join('; ')}.`;
}
