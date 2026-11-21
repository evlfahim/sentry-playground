/**
 * Regex testing panel with live matches, explanations, and step-limit safety.
 */

import { useState, useCallback, useMemo } from 'react';
import { executeRegex, analyzeRegex, type RegexResult, type RegexAnalysis, type RegexComponent } from '@sentry-playground/core';
import ResultPanel, { type ResultItem } from './ResultPanel';
import FilterBar from './FilterBar';

interface RegexPanelProps {
  /** Initial regex pattern. */
  initialPattern?: string;
  /** Initial flags. */
  initialFlags?: string;
  /** Initial input text. */
  initialInput?: string;
  /** Callback when a match is selected. */
  onMatchSelect?: (match: { pattern: string; input: string; match: string; index: number }) => void;
}

export default function RegexPanel({
  initialPattern = '',
  initialFlags = '',
  initialInput = '',
  onMatchSelect,
}: RegexPanelProps) {
  const [pattern, setPattern] = useState(initialPattern);
  const [flags, setFlags] = useState(initialFlags);
  const [input, setInput] = useState(initialInput);
  const [result, setResult] = useState<RegexResult | null>(null);
  const [analysis, setAnalysis] = useState<RegexAnalysis | null>(null);
  const [debounceTimer, setDebounceTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  // Debounced execution
  const runRegex = useCallback(
    (inputValue: string, patternValue: string, flagsValue: string) => {
      if (!patternValue) {
        setResult(null);
        setAnalysis(null);
        return;
      }
      const res = executeRegex(inputValue, patternValue, { global: true, maxSteps: 1_000_000 });
      setResult(res);
      const analysisResult = analyzeRegex(patternValue, flagsValue);
      setAnalysis(analysisResult);
    },
    [],
  );

  const handlePatternChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setPattern(value);
      const timer = setTimeout(() => runRegex(input, value, flags), 300);
      setDebounceTimer(timer);
    },
    [input, flags, runRegex],
  );

  const handleFlagsChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value.toLowerCase();
      setFlags(value);
      const timer = setTimeout(() => runRegex(input, pattern, value), 300);
      setDebounceTimer(timer);
    },
    [input, pattern, runRegex],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value;
      setInput(value);
      const timer = setTimeout(() => runRegex(value, pattern, flags), 300);
      setDebounceTimer(timer);
    },
    [pattern, flags, runRegex],
  );

  // Cleanup debounce timer on unmount
  useState(() => {
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  });

  const matches = useMemo(() => {
    if (!result?.valid || !result.matches) return [];
    return result.matches.map((m, i) => ({
      id: `match-${i}`,
      label: `Match ${i + 1}`,
      value: m.value,
      metadata: {
        index: String(m.index),
        length: String(m.value.length),
        ...m.groups,
      },
    }));
  }, [result]);

  const components = useMemo(() => {
    if (!analysis?.explanation?.components) return [];
    return analysis.explanation.components.map((c, i) => ({
      id: `component-${i}`,
      label: `Component ${i + 1}`,
      value: c.fragment,
      metadata: { meaning: c.meaning },
    }));
  }, [analysis]);

  const handleMatchSelect = useCallback(
    (item: ResultItem) => {
      if (result && onMatchSelect) {
        const idx = parseInt(item.id.replace('match-', ''), 10);
        const match = result.matches[idx];
        if (match) {
          onMatchSelect({
            pattern,
            input,
            match: match.value,
            index: match.index,
          });
        }
      }
    },
    [result, onMatchSelect, pattern, input],
  );

  return (
    <div>
      {/* Pattern and flags */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <div style={{ flex: 1 }}>
          <label
            style={{
              display: 'block',
              fontSize: 12,
              fontWeight: 600,
              color: '#333',
              marginBottom: 4,
            }}
          >
            Pattern
          </label>
          <input
            type="text"
            value={pattern}
            onChange={handlePatternChange}
            placeholder="Enter regex pattern..."
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid #ccc',
              borderRadius: 4,
              fontSize: 14,
              fontFamily: 'monospace',
              boxSizing: 'border-box',
            }}
          />
        </div>
        <div style={{ width: 120 }}>
          <label
            style={{
              display: 'block',
              fontSize: 12,
              fontWeight: 600,
              color: '#333',
              marginBottom: 4,
            }}
          >
            Flags
          </label>
          <input
            type="text"
            value={flags}
            onChange={handleFlagsChange}
            placeholder="gimuy"
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid #ccc',
              borderRadius: 4,
              fontSize: 14,
              fontFamily: 'monospace',
              boxSizing: 'border-box',
            }}
          />
        </div>
      </div>

      {/* Input */}
      <div style={{ marginBottom: 12 }}>
        <label
          style={{
            display: 'block',
            fontSize: 12,
            fontWeight: 600,
            color: '#333',
            marginBottom: 4,
          }}
        >
          Input
        </label>
        <textarea
          value={input}
          onChange={handleInputChange}
          placeholder="Enter text to test against..."
          rows={4}
          style={{
            width: '100%',
            padding: '8px 12px',
            border: '1px solid #ccc',
            borderRadius: 4,
            fontSize: 13,
            fontFamily: 'monospace',
            resize: 'vertical',
            boxSizing: 'border-box',
          }}
        />
      </div>

      {/* Error */}
      {result && !result.valid && result.error && (
        <div
          style={{
            padding: 12,
            background: '#fff3f3',
            border: '1px solid #ffcdd2',
            borderRadius: 6,
            color: '#d32f2f',
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Invalid Pattern</div>
          <div>{result.error}</div>
        </div>
      )}

      {/* ReDoS warning */}
      {result?.valid && result.error && (
        <div
          style={{
            padding: 12,
            background: '#fff8e1',
            border: '1px solid #ffe082',
            borderRadius: 6,
            color: '#f57f17',
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Safety Warning</div>
          <div>{result.error}</div>
        </div>
      )}

      {/* Results */}
      {result?.valid && result.matches && result.matches.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <FilterBar
            items={matches}
            getText={item => item.value}
            onFilterChange={(_, q) => {
              // FilterBar manages its own state, this is just for sync
            }}
            placeholder="Filter matches..."
          />
          <ResultPanel
            title={`Matches (${result.matches.length})`}
            items={matches}
            showFilter={false}
            onItemSelect={handleMatchSelect}
          />
        </div>
      )}

      {/* No matches */}
      {result?.valid && result.matches && result.matches.length === 0 && input && (
        <div
          style={{
            padding: 16,
            textAlign: 'center',
            color: '#888',
            fontSize: 13,
            background: '#fafafa',
            borderRadius: 6,
            border: '1px solid #e0e0e0',
            marginBottom: 12,
          }}
        >
          No matches found
        </div>
      )}

      {/* Explanation */}
      {analysis?.explanation && (
        <div>
          <div
            style={{
              padding: '8px 12px',
              background: '#f0f0f0',
              borderBottom: '1px solid #e0e0e0',
              fontSize: 12,
              color: '#333',
            }}
          >
            <strong>Explanation:</strong> {analysis.explanation.description}
          </div>
          <FilterBar
            items={components}
            getText={item => item.value}
            onFilterChange={(_, q) => {
              // FilterBar manages its own state
            }}
            placeholder="Filter components..."
          />
          <ResultPanel
            title="Components"
            items={components}
            showFilter={false}
          />
        </div>
      )}
    </div>
  );
}
