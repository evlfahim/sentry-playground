/**
 * Webview-specific JsonPathPanel that routes operations through the WebviewClient.
 */

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import type { JSONPathOptions, JSONPathQueryResult } from '@sentry-playground/core';
import ResultPanel, { type ResultItem } from '@sentry-playground/web/components/ResultPanel';
import FilterBar from '@sentry-playground/web/components/FilterBar';
import { webviewClient } from './client';

type QueryMode = 'jsonpath' | 'jq';

interface JsonPathPanelProps {
  json: unknown;
  initialQuery?: string;
  initialMode?: QueryMode;
  onResultSelect?: (result: { query: string; value: unknown; path?: string }) => void;
}

const DEBOUNCE_MS = 300;
const QUERY_OPTIONS: JSONPathOptions = { resultType: 'all', rfc9535Paths: true, includeJqPath: true };

export default function WebviewJsonPathPanel({
  json,
  initialQuery = '',
  initialMode = 'jsonpath',
  onResultSelect,
}: JsonPathPanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<QueryMode>(initialMode);
  const [result, setResult] = useState<JSONPathQueryResult | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the latest run may update state, so slow responses can't overwrite newer ones.
  const runIdRef = useRef(0);

  const runQuery = useCallback(async (jsonValue: unknown, queryValue: string, modeValue: QueryMode) => {
    const runId = ++runIdRef.current;
    if (!queryValue) {
      setResult(null);
      setRequestError(null);
      return;
    }
    try {
      const res =
        modeValue === 'jq'
          ? await webviewClient.queryWithJq(jsonValue, queryValue, QUERY_OPTIONS)
          : await webviewClient.queryJSONPath(jsonValue, queryValue, QUERY_OPTIONS);
      if (runId !== runIdRef.current) return;
      setResult(res);
      setRequestError(null);
    } catch (error) {
      if (runId !== runIdRef.current) return;
      setResult(null);
      setRequestError(error instanceof Error ? error.message : String(error));
    }
  }, []);

  const schedule = useCallback(
    (jsonValue: unknown, queryValue: string, modeValue: QueryMode) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void runQuery(jsonValue, queryValue, modeValue);
      }, DEBOUNCE_MS);
    },
    [runQuery],
  );

  // Re-run when the JSON document changes (and on mount for an initial query).
  const queryRef = useRef(query);
  const modeRef = useRef(mode);
  queryRef.current = query;
  modeRef.current = mode;
  useEffect(() => {
    if (queryRef.current) {
      void runQuery(json, queryRef.current, modeRef.current);
    }
  }, [json, runQuery]);

  // Clear any pending timer and ignore in-flight responses on unmount.
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      runIdRef.current++;
    },
    [],
  );

  const handleQueryChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setQuery(value);
      schedule(json, value, mode);
    },
    [json, mode, schedule],
  );

  const handleModeChange = useCallback(
    (newMode: QueryMode) => {
      setMode(newMode);
      schedule(json, query, newMode);
    },
    [json, query, schedule],
  );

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
          onResultSelect({ query, value: result.fullResults[idx].value, path: result.fullResults[idx].path });
        } else if (result.values[idx] !== undefined) {
          onResultSelect({ query, value: result.values[idx] });
        }
      }
    },
    [result, onResultSelect, query],
  );

  const modeButtonStyle = (target: QueryMode, color: string) => ({
    padding: '6px 12px',
    background: mode === target ? color : '#f0f0f0',
    color: mode === target ? '#fff' : '#333',
    border: '1px solid #ccc',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: mode === target ? 600 : 400,
  });

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button type="button" onClick={() => handleModeChange('jsonpath')} style={modeButtonStyle('jsonpath', '#4caf50')}>
          JSONPath
        </button>
        <button type="button" onClick={() => handleModeChange('jq')} style={modeButtonStyle('jq', '#ff9800')}>
          jq
        </button>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#333', marginBottom: 4 }}>
          {mode === 'jsonpath' ? 'JSONPath Expression' : 'jq Expression'}
        </label>
        <input
          type="text"
          value={query}
          onChange={handleQueryChange}
          placeholder={mode === 'jsonpath' ? '$.store.products[*].name' : '.store.products[].name'}
          style={{
            width: '100%', padding: '8px 12px', border: '1px solid #ccc', borderRadius: 4,
            fontSize: 14, fontFamily: 'monospace', boxSizing: 'border-box',
          }}
        />
      </div>

      {(requestError || result?.error) && (
        <div style={{ padding: 12, background: '#fff3f3', border: '1px solid #ffcdd2', borderRadius: 6, color: '#d32f2f', fontSize: 13, marginBottom: 12 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Query Error</div>
          <div>{requestError ?? result?.error}</div>
        </div>
      )}

      {resultItems.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <FilterBar items={resultItems} getText={item => item.value} onFilterChange={() => {}} placeholder="Filter results..." />
          <ResultPanel title={`Results (${resultItems.length})`} items={resultItems} showFilter={false} onItemSelect={handleResultSelect} />
        </div>
      )}

      {result && !result.error && resultItems.length === 0 && query && (
        <div style={{ padding: 16, textAlign: 'center', color: '#888', fontSize: 13, background: '#fafafa', borderRadius: 6, border: '1px solid #e0e0e0', marginBottom: 12 }}>
          No results found
        </div>
      )}
    </div>
  );
}
