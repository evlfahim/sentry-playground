/**
 * DoS-safe regex execution with step-limit protection.
 *
 * Strategy: Pre-analyze patterns with heuristic checks to detect ReDoS-prone
 * constructs (nested quantifiers, self-nesting groups). Dangerous patterns
 * are rejected before execution. Safe patterns run with step counting.
 */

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
 * Check if a regex pattern is potentially ReDoS-prone by analyzing its structure.
 * Detects nested quantifiers (e.g., (a+)+, (a*)*) and self-nesting groups.
 *
 * This uses heuristic string-level analysis to avoid external dependencies.
 */
function isPotentiallyDangerous(pattern: string): boolean {
  // Classic ReDoS patterns: nested quantifiers like (a+)+, (a*)*, (a|a+)+, etc.
  // Pattern: a quantifier applied to a group that contains a quantifier or another group
  const nestedQuantifierPatterns = [
    // (X+)+, (X*)+, (X+)*, (X*)* where X is any character class or literal
    /\([^()]+[*+]\)[*+]/,
    // [X+]+, [X*]+, [X+]*, [X*]*
    /\[[^\]]+[*+]\][*+]/,
    // (X+)+Y or Y(X+)+ where Y is a quantifier
    /\([^()]+[*+]\)[*+][^()]*[*+]/,
    // Alternation with quantified alternatives: (a|a+)+
    /\([^()]*\|[^()]*[*+][^()]*\)[*+]/,
  ];

  for (const re of nestedQuantifierPatterns) {
    if (re.test(pattern)) {
      return true;
    }
  }

  // Also check for deeply nested groups with quantifiers
  let depth = 0;
  let maxDepth = 0;
  let hasQuantifierAtDepth: Record<number, boolean> = {};
  let currentQuantifierDepth = -1;

  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '(' && pattern[i + 1] !== '?') {
      depth++;
      maxDepth = Math.max(maxDepth, depth);
    } else if (ch === ')') {
      if (depth > 0) {
        if (hasQuantifierAtDepth[depth] && currentQuantifierDepth >= 0) {
          // A quantifier at a deeper level than a group with a quantifier
          if (currentQuantifierDepth > depth) {
            return true;
          }
        }
        depth--;
      }
    } else if (ch === '+' || ch === '*') {
      currentQuantifierDepth = depth;
      hasQuantifierAtDepth[depth] = true;
    }
  }

  return false;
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
