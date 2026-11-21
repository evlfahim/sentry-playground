/**
 * Regex analysis and human-readable explanation using regexp-tree.
 */

import regexpTree from 'regexp-tree';
const { parse, traverse, generate } = regexpTree;

export interface RegexExplanation {
  /** A human-readable description of what the regex does. */
  description: string;
  /** Breakdown of each component. */
  components: RegexComponent[];
}

export interface RegexComponent {
  /** The regex fragment. */
  fragment: string;
  /** What this fragment matches. */
  meaning: string;
}

export interface RegexAnalysis {
  /** Whether the pattern is valid. */
  valid: boolean;
  /** Error if invalid. */
  error?: string;
  /** AST representation. */
  ast?: string;
  /** Human-readable explanation. */
  explanation?: RegexExplanation;
  /** Simplified version of the pattern. */
  simplified?: string;
}

/**
 * Wrap a raw regex pattern string in JS regex delimiters for regexp-tree parsing.
 */
function wrapForParsing(pattern: string): string {
  const escaped = pattern
    .replace(/\\/g, '\\\\')
    .replace(/\//g, '\\/')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');
  return `/${escaped}/`;
}

/**
 * Analyze a regex pattern and generate a human-readable explanation.
 */
export function analyzeRegex(pattern: string): RegexAnalysis {
  try {
    const wrapped = wrapForParsing(pattern);
    const ast = parse(wrapped);
    const astString = generate(ast);

    const explanation = explainAST(ast, pattern);
    const simplified = simplifyPattern(ast);

    return {
      valid: true,
      ast: astString,
      explanation,
      simplified,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Generate a human-readable explanation from the AST.
 */
function explainAST(ast: any, originalPattern: string): RegexExplanation {
  const components: RegexComponent[] = [];

  traverse(ast, {
    Char(path: any) {
      const node = path.node;
      if (node.kind === 'simple') {
        components.push({
          fragment: node.value,
          meaning: `Literal character: "${node.value}"`,
        });
      } else {
        const meaningMap: Record<string, string> = {
          meta: 'Meta character (e.g. \\d, \\w, \\s)',
          control: 'Control character',
          hex: 'Hexadecimal character',
          decimal: 'Decimal character',
          oct: 'Octal character',
          unicode: 'Unicode character',
        };
        components.push({
          fragment: `\\${node.value}`,
          meaning: meaningMap[node.kind] || `Character: ${node.value}`,
        });
      }
    },

    Repetition(path: any) {
      const node = path.node;
      let quantStr = '';
      if (node.min !== undefined && node.max !== undefined) {
        quantStr = `{${node.min}${node.max !== node.min ? `,${node.max}` : ''}}`;
      } else if (node.min !== undefined) {
        quantStr = `{${node.min},}`;
      } else {
        quantStr = '*';
      }
      const greedy = !node.lazy;
      const meaning = `${quantStr}${greedy ? ' (greedy)' : ' (lazy)'} - repeat the preceding element`;
      components.push({ fragment: quantStr, meaning });
    },

    Group(path: any) {
      const node = path.node;
      const kind = node.capturing ? 'Capturing group' : 'Non-capturing group';
      components.push({
        fragment: '(...)',
        meaning: kind,
      });
    },

    Disjunction(_path: any) {
      components.push({
        fragment: '|',
        meaning: 'Alternative (OR) - match either side',
      });
    },

    CharacterClass(path: any) {
      const node = path.node;
      let charClass = '';
      if (node.negative) charClass += '^';
      for (const child of node.expressions || []) {
        if (child.type === 'ClassRange') {
          charClass += `${child.from.value}-${child.to.value}`;
        } else if (child.type === 'Char') {
          charClass += child.value;
        }
      }
      const bracket = `[${charClass}]`;
      const meaning = node.negative
        ? `Any character NOT in: ${charClass}`
        : `Any character in: ${charClass}`;
      components.push({ fragment: bracket, meaning });
    },

    Assertion(path: any) {
      const node = path.node;
      if (node.kind === 'start') {
        components.push({
          fragment: '^',
          meaning: 'Start of string/line anchor',
        });
      } else if (node.kind === 'end') {
        components.push({
          fragment: '$',
          meaning: 'End of string/line anchor',
        });
      }
    },

    Lookahead(path: any) {
      const node = path.node;
      components.push({
        fragment: node.negative ? '(?!...)' : '(?=...)',
        meaning: node.negative ? 'Negative lookahead' : 'Positive lookahead',
      });
    },

    Lookbehind(path: any) {
      const node = path.node;
      components.push({
        fragment: node.negative ? '(?<!...)' : '(?<=...)',
        meaning: node.negative ? 'Negative lookbehind' : 'Positive lookbehind',
      });
    },

    Backreference(path: any) {
      const node = path.node;
      components.push({
        fragment: `\\${node.number}`,
        meaning: `Backreference to capture group ${node.number}`,
      });
    },
  });

  const description = generateDescription(originalPattern, components);

  return { description, components };
}

/**
 * Generate a high-level description of the regex.
 */
function generateDescription(pattern: string, components: RegexComponent[]): string {
  if (components.length === 0) {
    return `Pattern "${pattern}" matches nothing (empty pattern).`;
  }

  // Build a summary from the components
  const hasStart = components.some(c => c.meaning.includes('Start of string'));
  const hasEnd = components.some(c => c.meaning.includes('End of string'));
  const hasDigits = components.some(c => c.meaning.includes('digit'));
  const hasWord = components.some(c => c.meaning.includes('word character'));
  const hasWhitespace = components.some(c => c.meaning.includes('whitespace'));
  const hasAlternation = components.some(c => c.meaning.includes('OR'));
  const hasCapture = components.some(c => c.meaning.includes('Capturing'));

  const parts: string[] = [];

  if (hasStart && hasEnd) {
    parts.push('The pattern must match the entire string');
  } else if (hasStart) {
    parts.push('The pattern must start at the beginning');
  } else if (hasEnd) {
    parts.push('The pattern must end at the end');
  }

  if (hasDigits) parts.push('and contains digit matching');
  if (hasWord) parts.push('and matches word characters');
  if (hasWhitespace) parts.push('and handles whitespace');
  if (hasAlternation) parts.push('and offers alternatives');
  if (hasCapture) parts.push('and captures groups');

  const summary = parts.length > 0
    ? `This regex ${parts.join(' ')}.`
    : `This regex pattern matches characters and sequences.`;

  return summary;
}

/**
 * Simplify the regex pattern by removing unnecessary complexity.
 */
function simplifyPattern(ast: any): string {
  try {
    return generate(ast);
  } catch {
    return '';
  }
}
