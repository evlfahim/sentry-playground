/**
 * Webview App – the full playground UI rendered inside a VS Code webview.
 *
 * All operations go through the WebviewClient so the extension host performs
 * the actual work (regex, JSONPath, TypeScript conversion).
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import {
  parseJSON,
  stringifyJSON,
  type JSONParseResult,
  type JSONPathQueryResult,
  type RegexResult,
  type RegexAnalysis,
  type TSConversionResult,
} from '@sentry-playground/core';
import { webviewClient } from './client';
import {
  JsonTreeView,
  ExamplePresets,
  QueryHistory,
  type Preset,
  type HistoryEntry,
} from '@sentry-playground/web';
import WebviewRegexPanel from './WebviewRegexPanel';
import WebviewJsonPathPanel from './WebviewJsonPathPanel';

type MainTab = 'json' | 'regex' | 'jsonpath';

export default function App() {
  // ── JSON state ──────────────────────────────────────────────────────────────
  const [jsonInput, setJsonInput] = useState(
    JSON.stringify(
      {
        name: 'sentry-playground',
        version: '0.1.0',
        features: ['regex', 'jsonpath', 'typescript'],
        config: {
          maxDepth: 10,
          timeout: 5000,
          debug: false,
        },
      },
      null,
      2,
    ),
  );
  const [parseResult, setParseResult] = useState<JSONParseResult>(() => parseJSON(jsonInput));
  const [jsonTab, setJsonTab] = useState<'tree' | 'formatted' | 'typescript'>('tree');
  const [tsResult, setTsResult] = useState<TSConversionResult | null>(null);
  const [tsGenerating, setTsGenerating] = useState(false);

  // ── Regex state ─────────────────────────────────────────────────────────────
  const [regexPattern, setRegexPattern] = useState('');
  const [regexFlags, setRegexFlags] = useState('');
  const [regexInput, setRegexInput] = useState('');

  // ── JSONPath state ──────────────────────────────────────────────────────────
  const [jsonpathQuery, setJsonpathQuery] = useState('');
  const [jsonpathMode, setJsonpathMode] = useState<'jsonpath' | 'jq'>('jsonpath');

  // ── Main tab ────────────────────────────────────────────────────────────────
  const [mainTab, setMainTab] = useState<MainTab>('json');

  // ── Query history ───────────────────────────────────────────────────────────
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const historyIdRef = useRef(0);

  // ── Example presets ─────────────────────────────────────────────────────────
  const [presetCategory, setPresetCategory] = useState('all');

  // ── JSON handlers ───────────────────────────────────────────────────────────
  const handleJsonInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setJsonInput(value);
    setParseResult(parseJSON(value));
  }, []);

  const handleFormat = useCallback(async () => {
    if (parseResult.valid && parseResult.value) {
      try {
        const formatted = await webviewClient.stringifyJSON(parseResult.value, 2);
        setJsonInput(formatted);
        setParseResult(parseJSON(formatted));
      } catch {
        // stringify should never fail for valid JSON, but handle gracefully
      }
    }
  }, [parseResult]);

  const handleMinify = useCallback(async () => {
    if (parseResult.valid && parseResult.value) {
      try {
        const minified = await webviewClient.stringifyJSON(parseResult.value);
        setJsonInput(minified);
        setParseResult(parseJSON(minified));
      } catch {
        // stringify should never fail for valid JSON, but handle gracefully
      }
    }
  }, [parseResult]);

  const handleConvertToTS = useCallback(async () => {
    if (!parseResult.valid || !parseResult.value) return;
    setTsGenerating(true);
    setTsResult(null);
    try {
      const result = await webviewClient.convertToTypeScript(parseResult.value, { name: 'Root' });
      setTsResult(result);
    } catch {
      setTsResult({ valid: false, error: 'Conversion failed' });
    } finally {
      setTsGenerating(false);
    }
  }, [parseResult]);

  // ── Regex handlers ──────────────────────────────────────────────────────────
  const handleRegexMatchSelect = useCallback(
    (match: { pattern: string; input: string; match: string; index: number }) => {
      console.log('Match selected:', match);
    },
    [],
  );

  // ── JSONPath handlers ───────────────────────────────────────────────────────
  const handleJsonpathResultSelect = useCallback(
    (result: { query: string; value: unknown; path?: string }) => {
      console.log('Result selected:', result);
    },
    [],
  );

  // ── History helpers ─────────────────────────────────────────────────────────
  const addToHistory = useCallback(
    (entry: Omit<HistoryEntry, 'id' | 'timestamp'>) => {
      const newEntry: HistoryEntry = {
        ...entry,
        id: `hist-${++historyIdRef.current}`,
        timestamp: Date.now(),
      };
      setHistory(prev => [newEntry, ...prev].slice(0, 100));
    },
    [],
  );

  const handleHistorySelect = useCallback((entry: HistoryEntry) => {
    switch (entry.type) {
      case 'regex':
        setMainTab('regex');
        setRegexPattern(entry.query);
        setRegexInput(entry.label);
        break;
      case 'jsonpath':
      case 'jq':
        setMainTab('jsonpath');
        setJsonpathQuery(entry.query);
        setJsonpathMode(entry.type === 'jq' ? 'jq' : 'jsonpath');
        break;
      case 'json':
        setMainTab('json');
        setJsonInput(entry.query);
        setParseResult(parseJSON(entry.query));
        break;
    }
  }, []);

  const handleHistoryClear = useCallback(() => {
    setHistory([]);
  }, []);

  // ── Preset handler ──────────────────────────────────────────────────────────
  const handlePresetSelect = useCallback(
    (preset: Preset) => {
      switch (preset.category) {
        case 'regex':
          setMainTab('regex');
          setRegexPattern(preset.pattern || '');
          setRegexFlags(preset.flags || '');
          setRegexInput(preset.input || '');
          addToHistory({
            type: 'regex',
            label: preset.input || '',
            query: preset.pattern || '',
            resultCount: 0,
          });
          break;
        case 'json':
          setMainTab('json');
          setJsonInput(preset.json || '');
          setParseResult(parseJSON(preset.json || ''));
          addToHistory({
            type: 'json',
            label: preset.label,
            query: preset.json || '',
          });
          break;
        case 'jsonpath':
          setMainTab('jsonpath');
          setJsonpathQuery(preset.query || '');
          setJsonpathMode('jsonpath');
          addToHistory({
            type: 'jsonpath',
            label: preset.label,
            query: preset.query || '',
          });
          break;
        case 'jq':
          setMainTab('jsonpath');
          setJsonpathQuery(preset.query || '');
          setJsonpathMode('jq');
          addToHistory({
            type: 'jq',
            label: preset.label,
            query: preset.query || '',
          });
          break;
      }
    },
    [addToHistory],
  );

  // ── Styles ──────────────────────────────────────────────────────────────────
  const mainTabStyle = (tab: MainTab) => ({
    padding: '10px 16px',
    background: mainTab === tab ? '#4a90d9' : '#f0f0f0',
    color: mainTab === tab ? 'white' : '#333',
    border: '1px solid #ccc',
    borderBottom: mainTab === tab ? '1px solid #4a90d9' : '1px solid #ccc',
    borderRadius: '6px 6px 0 0',
    cursor: 'pointer',
    fontSize: 14,
    fontWeight: mainTab === tab ? 600 : 400,
    marginRight: 4,
  });

  const jsonTabStyle = (tab: 'tree' | 'formatted' | 'typescript') => ({
    padding: '6px 12px',
    background: jsonTab === tab ? '#4a90d9' : '#f0f0f0',
    color: jsonTab === tab ? 'white' : '#333',
    border: '1px solid #ccc',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: jsonTab === tab ? 600 : 400,
  });

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      {/* Header */}
      <header style={{ marginBottom: 24, borderBottom: '2px solid #4a90d9', paddingBottom: 16 }}>
        <h1 style={{ margin: 0, color: '#333', fontSize: 24 }}>sentry-playground</h1>
        <p style={{ margin: '4px 0 0', color: '#666', fontSize: 14 }}>
          Local-first, DoS-safe regex and JSON playground with live explanations, RFC 9535-aligned JSONPath, and
          TypeScript conversion.
        </p>
      </header>

      {/* Main navigation tabs */}
      <nav style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', borderBottom: '2px solid #e0e0e0' }}>
          <button type="button" onClick={() => setMainTab('json')} style={mainTabStyle('json')}>
            📋 JSON
          </button>
          <button type="button" onClick={() => setMainTab('regex')} style={mainTabStyle('regex')}>
            🔍 Regex
          </button>
          <button type="button" onClick={() => setMainTab('jsonpath')} style={mainTabStyle('jsonpath')}>
            🗺️ JSONPath
          </button>
        </div>
      </nav>

      {/* Side panels: presets and history */}
      <div style={{ display: 'flex', gap: 24, marginBottom: 24 }}>
        <div style={{ width: 280, flexShrink: 0 }}>
          <ExamplePresets
            onSelect={handlePresetSelect}
            activeCategory={presetCategory}
            onCategoryChange={setPresetCategory}
          />
        </div>
        <div style={{ width: 280, flexShrink: 0 }}>
          <QueryHistory
            entries={history}
            onSelect={handleHistorySelect}
            onClear={handleHistoryClear}
          />
        </div>
      </div>

      {/* Main content area */}
      <main>
        {/* ── JSON tab ──────────────────────────────────────────────────────── */}
        {mainTab === 'json' && (
          <section>
            <h2 style={{ fontSize: 18, marginBottom: 12, color: '#333' }}>JSON Input</h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <button
                onClick={handleFormat}
                style={{
                  padding: '6px 12px',
                  background: '#4a90d9',
                  color: 'white',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                }}
              >
                Format
              </button>
              <button
                onClick={handleMinify}
                style={{
                  padding: '6px 12px',
                  background: '#666',
                  color: 'white',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                }}
              >
                Minify
              </button>
            </div>
            <textarea
              value={jsonInput}
              onChange={handleJsonInputChange}
              style={{
                width: '100%',
                minHeight: 200,
                fontFamily: 'monospace',
                fontSize: 13,
                padding: 12,
                border: '1px solid #ccc',
                borderRadius: 4,
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
              placeholder="Paste JSON here..."
            />
            {parseResult.error && (
              <div style={{ color: '#d32f2f', marginTop: 8, fontSize: 13 }}>
                ⚠️ {parseResult.error}
              </div>
            )}
            {parseResult.valid && (
              <div style={{ color: '#388e3c', marginTop: 8, fontSize: 13 }}>
                ✓ Valid JSON ({parseResult.bytesParsed} bytes)
              </div>
            )}

            {parseResult.valid && parseResult.value != null && (
              <section style={{ marginTop: 24 }}>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <button onClick={() => setJsonTab('tree')} style={jsonTabStyle('tree')}>
                    Tree View
                  </button>
                  <button onClick={() => setJsonTab('formatted')} style={jsonTabStyle('formatted')}>
                    Formatted
                  </button>
                  <button onClick={() => setJsonTab('typescript')} style={jsonTabStyle('typescript')}>
                    TypeScript
                  </button>
                </div>

                {jsonTab === 'tree' && (
                  <JsonTreeView value={parseResult.value as Record<string, unknown>} title="JSON Tree" />
                )}

                {jsonTab === 'formatted' && (
                  <pre
                    style={{
                      background: '#fafafa',
                      padding: 16,
                      borderRadius: 8,
                      border: '1px solid #e0e0e0',
                      overflow: 'auto',
                      maxHeight: '60vh',
                      fontSize: 13,
                      fontFamily: 'monospace',
                    }}
                  >
                    {stringifyJSON(parseResult.value, 2)}
                  </pre>
                )}

                {jsonTab === 'typescript' && (
                  <div>
                    <button
                      onClick={handleConvertToTS}
                      disabled={tsGenerating}
                      style={{
                        padding: '6px 12px',
                        background: '#4a90d9',
                        color: 'white',
                        border: 'none',
                        borderRadius: 4,
                        cursor: tsGenerating ? 'not-allowed' : 'pointer',
                        marginBottom: 8,
                      }}
                    >
                      {tsGenerating ? 'Generating...' : 'Convert to TypeScript'}
                    </button>
                    {tsResult && (
                      <>
                        {tsResult.valid ? (
                          <pre
                            style={{
                              background: '#fafafa',
                              padding: 16,
                              borderRadius: 8,
                              border: '1px solid #e0e0e0',
                              overflow: 'auto',
                              maxHeight: '60vh',
                              fontSize: 13,
                              fontFamily: 'monospace',
                            }}
                          >
                            {tsResult.code}
                          </pre>
                        ) : (
                          <div style={{ color: '#d32f2f', marginTop: 8, fontSize: 13 }}>
                            ⚠️ {tsResult.error}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </section>
            )}
          </section>
        )}

        {/* ── Regex tab ─────────────────────────────────────────────────────── */}
        {mainTab === 'regex' && (
          <section>
            <h2 style={{ fontSize: 18, marginBottom: 12, color: '#333' }}>Regex Tester</h2>
            <WebviewRegexPanel
              initialPattern={regexPattern}
              initialFlags={regexFlags}
              initialInput={regexInput}
              onMatchSelect={handleRegexMatchSelect}
            />
          </section>
        )}

        {/* ── JSONPath tab ──────────────────────────────────────────────────── */}
        {mainTab === 'jsonpath' && (
          <section>
            <h2 style={{ fontSize: 18, marginBottom: 12, color: '#333' }}>JSONPath / jq Query</h2>
            {parseResult.valid && parseResult.value != null ? (
              <WebviewJsonPathPanel
                json={parseResult.value}
                initialQuery={jsonpathQuery}
                initialMode={jsonpathMode}
                onResultSelect={handleJsonpathResultSelect}
              />
            ) : (
              <div
                style={{
                  padding: 24,
                  textAlign: 'center',
                  color: '#888',
                  background: '#fafafa',
                  borderRadius: 8,
                  border: '1px solid #e0e0e0',
                }}
              >
                <div style={{ marginBottom: 8 }}>⚠️</div>
                <div>
                  {parseResult.error
                    ? `Please fix the JSON error first (${parseResult.error})`
                    : 'Please enter valid JSON in the JSON tab to query it.'}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Footer */}
      <footer
        style={{
          marginTop: 48,
          paddingTop: 16,
          borderTop: '1px solid #e0e0e0',
          textAlign: 'center',
          color: '#888',
          fontSize: 12,
        }}
      >
        sentry-playground · Local-first · DoS-safe · RFC 9535 JSONPath
      </footer>
    </div>
  );
}
