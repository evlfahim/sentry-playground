/**
 * Webview-specific RegexPanel that routes operations through the WebviewClient
 * instead of calling core functions directly.
 */

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import type { RegexResult, RegexAnalysis } from '@sentry-playground/core';
import ResultPanel, { type ResultItem } from '@sentry-playground/web/components/ResultPanel';
import FilterBar from '@sentry-playground/web/components/FilterBar';
import { webviewClient } from './client';

interface RegexPanelProps {
  initialPattern?: string;
  initialFlags?: string;
  initialInput?: string;
  onMatchSelect?: (match: { pattern: string; input: string; match: string; index: number }) => void;
}

const DEBOUNCE_MS = 300;

export default function WebviewRegexPanel({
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
  const [requestError, setRequestError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the latest run may update state, so slow responses can't overwrite newer ones.
  const runIdRef = useRef(0);

  const runRegex = useCallback(async (inputValue: string, patternValue: string, flagsValue: string) => {
    const runId = ++runIdRef.current;
    if (!patternValue) {
      setResult(null);
      setAnalysis(null);
      setRequestError(null);
      return;
    }
    try {
      // maxSteps is omitted so the host applies the `sentryPlayground.regexMaxSteps` setting.
      const [res, analysisResult] = await Promise.all([
        webviewClient.executeRegex(inputValue, patternValue, { global: true }),
        webviewClient.analyzeRegex(patternValue, flagsValue || undefined),
      ]);
      if (runId !== runIdRef.current) return;
      setResult(res);
      setAnalysis(analysisResult);
      setRequestError(null);
    } catch (error) {
      if (runId !== runIdRef.current) return;
      setResult(null);
      setAnalysis(null);
      setRequestError(error instanceof Error ? error.message : String(error));
    }
  }, []);

  const schedule = useCallback(
    (inputValue: string, patternValue: string, flagsValue: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void runRegex(inputValue, patternValue, flagsValue);
      }, DEBOUNCE_MS);
    },
    [runRegex],
  );

  // Run once for the initial values (e.g. a preset), and clear any pending timer on unmount.
  useEffect(() => {
    if (initialPattern) {
      void runRegex(initialInput, initialPattern, initialFlags);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      runIdRef.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePatternChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setPattern(value);
      schedule(input, value, flags);
    },
    [input, flags, schedule],
  );

  const handleFlagsChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value.toLowerCase();
      setFlags(value);
      schedule(input, pattern, value);
    },
    [input, pattern, schedule],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value;
      setInput(value);
      schedule(value, pattern, flags);
    },
    [pattern, flags, schedule],
  );

  const matches = useMemo((): ResultItem[] => {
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

  const components = useMemo((): ResultItem[] => {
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
          onMatchSelect({ pattern, input, match: match.value, index: match.index });
        }
      }
    },
    [result, onMatchSelect, pattern, input],
  );

  const labelStyle = { display: 'block', fontSize: 12, fontWeight: 600, color: '#333', marginBottom: 4 } as const;
  const fieldStyle = {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #ccc',
    borderRadius: 4,
    fontSize: 14,
    fontFamily: 'monospace',
    boxSizing: 'border-box',
  } as const;

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>Pattern</label>
          <input
            type="text"
            value={pattern}
            onChange={handlePatternChange}
            placeholder="Enter regex pattern..."
            style={fieldStyle}
          />
        </div>
        <div style={{ width: 120 }}>
          <label style={labelStyle}>Flags</label>
          <input type="text" value={flags} onChange={handleFlagsChange} placeholder="gimuy" style={fieldStyle} />
        </div>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label style={labelStyle}>Input</label>
        <textarea
          value={input}
          onChange={handleInputChange}
          placeholder="Enter text to test against..."
          rows={4}
          style={{ ...fieldStyle, fontSize: 13, resize: 'vertical' }}
        />
      </div>

      {requestError && (
        <div style={{ padding: 12, background: '#fff3f3', border: '1px solid #ffcdd2', borderRadius: 6, color: '#d32f2f', fontSize: 13, marginBottom: 12 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Request Failed</div>
          <div>{requestError}</div>
        </div>
      )}

      {result && !result.valid && result.error && (
        <div style={{ padding: 12, background: '#fff3f3', border: '1px solid #ffcdd2', borderRadius: 6, color: '#d32f2f', fontSize: 13, marginBottom: 12 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Invalid Pattern</div>
          <div>{result.error}</div>
        </div>
      )}

      {result?.valid && result.error && (
        <div style={{ padding: 12, background: '#fff8e1', border: '1px solid #ffe082', borderRadius: 6, color: '#f57f17', fontSize: 13, marginBottom: 12 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Safety Warning</div>
          <div>{result.error}</div>
        </div>
      )}

      {result?.valid && result.matches && result.matches.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <FilterBar items={matches} getText={item => item.value} onFilterChange={() => {}} placeholder="Filter matches..." />
          <ResultPanel title={`Matches (${result.matches.length})`} items={matches} showFilter={false} onItemSelect={handleMatchSelect} />
        </div>
      )}

      {result?.valid && result.matches && result.matches.length === 0 && input && (
        <div style={{ padding: 16, textAlign: 'center', color: '#888', fontSize: 13, background: '#fafafa', borderRadius: 6, border: '1px solid #e0e0e0', marginBottom: 12 }}>
          No matches found
        </div>
      )}

      {analysis?.explanation && (
        <div>
          <div style={{ padding: '8px 12px', background: '#f0f0f0', borderBottom: '1px solid #e0e0e0', fontSize: 12, color: '#333' }}>
            <strong>Explanation:</strong> {analysis.explanation.description}
          </div>
          <FilterBar items={components} getText={item => item.value} onFilterChange={() => {}} placeholder="Filter components..." />
          <ResultPanel title="Components" items={components} showFilter={false} />
        </div>
      )}
    </div>
  );
}
