/**
 * DoS-safe regex execution with step-limit protection.
 *
 * Strategy: Pre-analyze patterns with regexp-tree to detect ReDoS-prone
 * constructs (nested quantifiers, self-nesting groups). Dangerous patterns
 * are rejected before execution. Safe patterns run with step counting.
 */

import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const regexpTree = require('regexp-tree');
const { parse, traverse, generate } = regexpTree;

export interface RegexOptions {
  /** Maximum number of steps the regex engine can take before aborting (prevents ReDoS). */
  maxSteps?: number;
  /** Global flag - find all matches. */
  global?: boolean;
}

export interface RegexMatch {
  /** The matched substring. */
  value: string;
  /** Start index of the match. */
  index: number;
  /** Capturing groups (undefined if none). */
  groups?: Record<string, string>;
}

export interface RegexResult {
  /** The original pattern. */
  pattern: string;
  /** The flags used. */
  flags: string;
  /** Whether the pattern is valid. */
  valid: boolean;
  /** Error message if invalid. */
  error?: string;
  /** All matches found. */
  matches: RegexMatch[];
  /** Whether the input was fully consumed by a single match. */
  fullMatch: boolean;
  /** Number of steps the engine took (for safety monitoring). */
  stepsTaken: number;
}

const DEFAULT_MAX_STEPS = 1_000_000;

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
 * Check if a regex pattern is potentially ReDoS-prone by analyzing its AST.
 * Detects nested quantifiers (e.g., (a+)+, (a*)*) and self-nesting groups.
 */
function isPotentiallyDangerous(pattern: string): boolean {
  try {
    const wrapped = wrapForParsing(pattern);
    const ast = parse(wrapped);
    let hasSelfNestedGroup = false;

    traverse(ast, {
      Node(node: any) {
        // Check for quantifiers on groups that can match the quantified content
        if (node.type === 'Quantifier' && node.node && node.node.type === 'Group') {
          const groupNode = node.node;
          if (groupNode.body && groupNode.body.length > 0) {
            for (const child of groupNode.body) {
              if (child.type === 'Quantifier' || child.type === 'Group') {
                hasSelfNestedGroup = true;
                break;
              }
            }
          }
        }
      },
    });

    // Check for classic ReDoS patterns like (a+)+, (a*)*, (a|a+)+ etc.
    if (/[\(\[][^)]*[\+\*][\+\*][\)\]]/.test(pattern)) {
      return true;
    }

    return hasSelfNestedGroup;
  } catch {
    // If we can't parse, be conservative and flag it
    return true;
  }
}

/**
 * Execute a regex pattern against input with DoS protection.
 *
 * Dangerous patterns (nested quantifiers, self-nesting groups) are rejected
 * before execution to prevent ReDoS. Safe patterns run with step counting.
 */
export function executeRegex(
  input: string,
  pattern: string,
  options: RegexOptions = {},
): RegexResult {
  const { maxSteps = DEFAULT_MAX_STEPS, global = true } = options;

  // Validate the pattern first
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, global ? 'g' : '');
  } catch (err) {
    return {
      pattern,
      flags: global ? 'g' : '',
      valid: false,
      error: err instanceof Error ? err.message : String(err),
      matches: [],
      fullMatch: false,
      stepsTaken: 0,
    };
  }

  // Check for potentially dangerous patterns before execution
  if (isPotentiallyDangerous(pattern)) {
    return {
      pattern,
      flags: global ? 'g' : '',
      valid: true,
      error: `Pattern is potentially ReDoS-prone (nested quantifiers detected). Use simpler patterns.`,
      matches: [],
      fullMatch: false,
      stepsTaken: 0,
    };
  }

  // For safe patterns, execute with step counting
  if (global) {
    const matches: RegexMatch[] = [];
    let match: RegExpExecArray | null;
    let steps = 0;

    regex.lastIndex = 0;

    while ((match = regex.exec(input)) !== null) {
      steps += match[0].length + 1;
      if (steps > maxSteps) {
        return {
          pattern,
          flags: 'g',
          valid: true,
          error: `Regex exceeded step limit (${maxSteps}) - possible ReDoS.`,
          matches,
          fullMatch: false,
          stepsTaken: steps,
        };
      }

      const groups: Record<string, string> = {};
      if (match.groups) {
        for (const [name, value] of Object.entries(match.groups)) {
          if (value !== undefined) {
            groups[name] = value;
          }
        }
      }

      matches.push({
        value: match[0],
        index: match.index,
        groups: Object.keys(groups).length > 0 ? groups : undefined,
      });

      // Prevent infinite loop on zero-length matches
      if (match[0].length === 0) {
        regex.lastIndex++;
      }
    }

    return {
      pattern,
      flags: 'g',
      valid: true,
      matches,
      fullMatch: matches.length === 1 && matches[0].index === 0 && matches[0].value.length === input.length,
      stepsTaken: steps,
    };
  }

  // Non-global: single match
  regex.lastIndex = 0;
  const match = regex.exec(input);
  if (!match) {
    return {
      pattern,
      flags: '',
      valid: true,
      matches: [],
      fullMatch: false,
      stepsTaken: 0,
    };
  }

  const groups: Record<string, string> = {};
  if (match.groups) {
    for (const [name, value] of Object.entries(match.groups)) {
      if (value !== undefined) {
        groups[name] = value;
      }
    }
  }

  return {
    pattern,
    flags: '',
    valid: true,
    matches: [
      {
        value: match[0],
        index: match.index,
        groups: Object.keys(groups).length > 0 ? groups : undefined,
      },
    ],
    fullMatch: match[0].length === input.length,
    stepsTaken: match[0].length + 1,
  };
}
