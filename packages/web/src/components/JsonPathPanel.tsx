/**
 * JSONPath/jq query panel with live results.
 */

import { useState, useCallback, useMemo } from 'react';
import { queryJSONPath, queryWithJq, type JSONPathQueryResult } from '@sentry-playground/core';
import ResultPanel, { type ResultItem } from './ResultPanel';
import FilterBar from './FilterBar';

interface JsonPathPanelProps {
  /** The parsed JSON value. */
  json: unknown;
  /** Initial query expression. */
  initialQuery?: string;
  /** Query mode: 'jsonpath' or 'jq'. */
  initialMode?: 'jsonpath' | 'jq';
  /** Callback when a result is selected. */
  onResultSelect?: (result: { query: string; value: unknown; path?: string }) => void;
}

export default function JsonPathPanel({
  json,
  initialQuery = '',
  initialMode = 'jsonpath',
  onResultSelect,
}: JsonPathPanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<'jsonpath' | 'jq'>(initialMode);
  const [result, setResult] = useState<JSONPathQueryResult | null>(null);
  const [debounceTimer, setDebounceTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  const runQuery = useCallback(
    (jsonValue: unknown, queryValue: string, modeValue: 'jsonpath' | 'jq') => {
      if (!queryValue) {
        setResult(null);
        return;
      }
      let res: JSONPathQueryResult;
      if (modeValue === 'jq') {
        res = queryWithJq(jsonValue, queryValue, { resultType: 'all', rfc9535Paths: true, includeJqPath: true });
      } else {
        res = queryJSONPath(jsonValue, queryValue, { resultType: 'all', rfc9535Paths: true, includeJqPath: true });
      }
      setResult(res);
    },
    [],
  );

  const handleQueryChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setQuery(value);
      const timer = setTimeout(() => runQuery(json, value, mode), 300);
      setDebounceTimer(timer);
    },
    [json, mode, runQuery],
  );

  const handleModeChange = useCallback(
    (newMode: 'jsonpath' | 'jq') => {
      setMode(newMode);
      const timer = setTimeout(() => runQuery(json, query, newMode), 300);
      setDebounceTimer(timer);
    },
    [json, query, runQuery],
  );

  // Cleanup
  useState(() => {
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  });

  const resultItems = useMemo((): ResultItem[] => {
    if (!result || result.error) return [];
    if (result.fullResults) {
      return result.fullResults.map((r, i) => ({
        id: `result-${i}`,
        label: r.path,
        value: typeof r.value === 'string' ? r.value : JSON.stringify(r.value, null, 2),
        metadata: {
          path: r.path,
          ...(r.pointer ? { pointer: r.pointer } : {}),
          ...(r.jqPath ? { jq: r.jqPath } : {}),
        },
      }));
    }
    return result.values.map((v, i) => ({
      id: `result-${i}`,
      label: `Result ${i + 1}`,
      value: typeof v === 'string' ? v : JSON.stringify(v, null, 2),
    }));
  }, [result]);

  const handleResultSelect = useCallback(
    (item: ResultItem) => {
      if (result && onResultSelect) {
        const idx = parseInt(item.id.replace('result-', ''), 10);
        if (result.fullResults && result.fullResults[idx]) {
          onResultSelect({
            query,
            value: result.fullResults[idx].value,
            path: result.fullResults[idx].path,
          });
        } else if (result.values[idx] !== undefined) {
          onResultSelect({
            query,
            value: result.values[idx],
          });
        }
      }
    },
    [result, onResultSelect, query],
  );

  return (
    <div>
      {/* Mode toggle */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button
          type="button"
          onClick={() => handleModeChange('jsonpath')}
          style={{
            padding: '6px 12px',
            background: mode === 'jsonpath' ? '#4caf50' : '#f0f0f0',
            color: mode === 'jsonpath' ? '#fff' : '#333',
            border: '1px solid #ccc',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 12,
            fontWeight: mode === 'jsonpath' ? 600 : 400,
          }}
        >
          JSONPath
        </button>
        <button
          type="button"
          onClick={() => handleModeChange('jq')}
          style={{
            padding: '6px 12px',
            background: mode === 'jq' ? '#ff9800' : '#f0f0f0',
            color: mode === 'jq' ? '#fff' : '#333',
            border: '1px solid #ccc',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 12,
            fontWeight: mode === 'jq' ? 600 : 400,
          }}
        >
          jq
        </button>
      </div>

      {/* Query input */}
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
          {mode === 'jsonpath' ? 'JSONPath Expression' : 'jq Expression'}
        </label>
        <input
          type="text"
          value={query}
          onChange={handleQueryChange}
          placeholder={mode === 'jsonpath' ? '$.store.products[*].name' : '.store.products[].name'}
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

      {/* Error */}
      {result?.error && (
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
          <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Query Error</div>
          <div>{result.error}</div>
        </div>
      )}

      {/* Results */}
      {result?.fullResults && result.fullResults.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <FilterBar
            items={resultItems}
            getText={item => item.value}
            onFilterChange={(_, q) => {
              // FilterBar manages its own state
            }}
            placeholder="Filter results..."
          />
          <ResultPanel
            title={`Results (${result.fullResults.length})`}
            items={resultItems}
            showFilter={false}
            onItemSelect={handleResultSelect}
          />
        </div>
      )}

      {/* No results */}
      {result?.fullResults && result.fullResults.length === 0 && query && (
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
          No results found
        </div>
      )}
    </div>
  );
}
