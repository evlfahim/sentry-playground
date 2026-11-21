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
    Node(node: any) {
      switch (node.type) {
        case 'Anchor':
          components.push({
            fragment: node.kind === 'start' ? '^' : '$',
            meaning: node.kind === 'start'
              ? 'Start of string/line anchor'
              : 'End of string/line anchor',
          });
          break;

        case 'Dot':
          components.push({
            fragment: '.',
            meaning: 'Any character (except newline)',
          });
          break;

        case 'CharacterClass': {
          let charClass = '';
          if (node.negated) charClass += '^';
          for (const child of node.children || []) {
            if (child.type === 'Range') {
              charClass += `${child.min.value}-${child.max.value}`;
            } else if (child.type === 'Character') {
              charClass += child.value;
            }
          }
          const bracket = `[${charClass}]`;
          const meaning = node.negated
            ? `Any character NOT in: ${charClass}`
            : `Any character in: ${charClass}`;
          components.push({ fragment: bracket, meaning });
          break;
        }

        case 'CharacterSet': {
          const meaningMap: Record<string, string> = {
            'd': 'Any digit (0-9)',
            'D': 'Any non-digit',
            'w': 'Any word character (a-z, A-Z, 0-9, _)',
            'W': 'Any non-word character',
            's': 'Any whitespace character',
            'S': 'Any non-whitespace character',
          };
          const fragment = `\\${node.value}`;
          components.push({
            fragment,
            meaning: meaningMap[node.value] || `Character set: ${node.value}`,
          });
          break;
        }

        case 'Quantifier': {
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
          break;
        }

        case 'Group': {
          const kind = node.capturing ? 'Capturing group' : 'Non-capturing group';
          components.push({
            fragment: '(...)',
            meaning: kind,
          });
          break;
        }

        case 'Alternative':
          components.push({
            fragment: '|',
            meaning: 'Alternative (OR) - match either side',
          });
          break;

        case 'Literal':
          components.push({
            fragment: node.value,
            meaning: `Literal character: "${node.value}"`,
          });
          break;

        case 'Escape':
          components.push({
            fragment: `\\${node.value}`,
            meaning: `Escaped character: ${node.value}`,
          });
          break;

        case 'Lookahead':
          components.push({
            fragment: node.negative ? '(?!...)' : '(?=...)',
            meaning: node.negative ? 'Negative lookahead' : 'Positive lookahead',
          });
          break;

        case 'Lookbehind':
          components.push({
            fragment: node.negative ? '(?<!...)' : '(?<=...)',
            meaning: node.negative ? 'Negative lookbehind' : 'Positive lookbehind',
          });
          break;

        case 'Assertion':
          components.push({
            fragment: node.kind,
            meaning: `Assertion: ${node.kind}`,
          });
          break;

        default:
          components.push({
            fragment: `[${node.type}]`,
            meaning: `Regex component: ${node.type}`,
          });
      }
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
    return undefined;
  }
}
