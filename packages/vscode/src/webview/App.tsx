/**
 * Webview App – the playground UI rendered inside a VS Code webview.
 *
 * It reuses the UI components from `packages/web`. Regex execution/analysis,
 * JSONPath/jq queries, formatting and TypeScript conversion are sent to the
 * extension host through the WebviewClient; only live JSON validation while
 * typing runs locally (it is a plain `JSON.parse`).
 *
 * Components are imported by file rather than from the web package index,
 * because the index also exports the web RegexPanel/JsonPathPanel, which call
 * `core` directly and would pull jsonpath-plus/regexp-tree into the bundle.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { TSConversionResult } from '@sentry-playground/core';
import { parseJSON, stringifyJSON, type JSONParseResult } from '@sentry-playground/core/json/parse';
import JsonTreeView from '@sentry-playground/web/components/JsonTreeView';
import ExamplePresets, { type Preset } from '@sentry-playground/web/components/ExamplePresets';
import QueryHistory, { type HistoryEntry } from '@sentry-playground/web/components/QueryHistory';
import type { WebviewView } from '../protocol';
import { webviewClient } from './client';
import WebviewRegexPanel from './WebviewRegexPanel';
import WebviewJsonPathPanel from './WebviewJsonPathPanel';

type MainTab = 'json' | 'regex' | 'jsonpath';
type JsonTab = 'tree' | 'formatted' | 'typescript';

function tabsForView(view: WebviewView): { mainTab: MainTab; jsonTab?: JsonTab } {
  switch (view) {
    case 'typescript':
      return { mainTab: 'json', jsonTab: 'typescript' };
    case 'regex':
      return { mainTab: 'regex' };
    case 'jsonpath':
      return { mainTab: 'jsonpath' };
    default:
      return { mainTab: 'json' };
  }
}

export interface AppProps {
  /** View to show first (from the `data-view` attribute the extension sets). */
  initialView?: WebviewView;
}

export default function App({ initialView = 'json' }: AppProps) {
  const initialTabs = tabsForView(initialView);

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
  const [jsonTab, setJsonTab] = useState<JsonTab>(initialTabs.jsonTab ?? 'tree');
  const [tsResult, setTsResult] = useState<TSConversionResult | null>(null);
  const [tsGenerating, setTsGenerating] = useState(false);
  const [hostError, setHostError] = useState<string | null>(null);

  // ── Regex state ─────────────────────────────────────────────────────────────
  const [regexPattern, setRegexPattern] = useState('');
  const [regexFlags, setRegexFlags] = useState('');
  const [regexInput, setRegexInput] = useState('');

  // ── JSONPath state ──────────────────────────────────────────────────────────
  const [jsonpathQuery, setJsonpathQuery] = useState('');
  const [jsonpathMode, setJsonpathMode] = useState<'jsonpath' | 'jq'>('jsonpath');

  // ── Main tab ────────────────────────────────────────────────────────────────
  const [mainTab, setMainTab] = useState<MainTab>(initialTabs.mainTab);

  // ── Query history ───────────────────────────────────────────────────────────
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const historyIdRef = useRef(0);

  // ── Example presets ─────────────────────────────────────────────────────────
  const [presetCategory, setPresetCategory] = useState('all');

  // ── Host messages ───────────────────────────────────────────────────────────
  // The extension asks us to switch views when a command re-reveals the panel.
  useEffect(
    () =>
      webviewClient.onHostMessage(message => {
        const tabs = tabsForView(message.view);
        setMainTab(tabs.mainTab);
        if (tabs.jsonTab) {
          setJsonTab(tabs.jsonTab);
        }
      }),
    [],
  );

  // ── JSON handlers ───────────────────────────────────────────────────────────
  const applyJsonText = useCallback((value: string) => {
    setJsonInput(value);
    setParseResult(parseJSON(value));
  }, []);

  const handleJsonInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      applyJsonText(e.target.value);
    },
    [applyJsonText],
  );

  const reformat = useCallback(
    async (indent: number | string) => {
      if (!parseResult.valid) return;
      try {
        setHostError(null);
        applyJsonText(await webviewClient.stringifyJSON(parseResult.value, indent));
      } catch (error) {
        setHostError(error instanceof Error ? error.message : String(error));
      }
    },
    [parseResult, applyJsonText],
  );

  const handleFormat = useCallback(() => reformat(2), [reformat]);
  // An empty-string indent gives compact output (a missing indent defaults to 2).
  const handleMinify = useCallback(() => reformat(''), [reformat]);

  const handleConvertToTS = useCallback(async () => {
    if (!parseResult.valid) return;
    setTsGenerating(true);
    setTsResult(null);
    try {
      const result = await webviewClient.convertToTypeScript(parseResult.value, { name: 'Root' });
      setTsResult(result);
    } catch (error) {
      setTsResult({ valid: false, error: error instanceof Error ? error.message : 'Conversion failed' });
    } finally {
      setTsGenerating(false);
    }
  }, [parseResult]);

  // ── History helpers ─────────────────────────────────────────────────────────
  const addToHistory = useCallback((entry: Omit<HistoryEntry, 'id' | 'timestamp'>) => {
    const newEntry: HistoryEntry = {
      ...entry,
      id: `hist-${++historyIdRef.current}`,
      timestamp: Date.now(),
    };
    setHistory(prev => [newEntry, ...prev].slice(0, 100));
  }, []);

  const handleHistorySelect = useCallback(
    (entry: HistoryEntry) => {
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
          applyJsonText(entry.query);
          break;
      }
    },
    [applyJsonText],
  );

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
          applyJsonText(preset.json || '');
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
    [addToHistory, applyJsonText],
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

  const jsonTabStyle = (tab: JsonTab) => ({
    padding: '6px 12px',
    background: jsonTab === tab ? '#4a90d9' : '#f0f0f0',
    color: jsonTab === tab ? 'white' : '#333',
    border: '1px solid #ccc',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: jsonTab === tab ? 600 : 400,
  });

  const preStyle = {
    background: '#fafafa',
    padding: 16,
    borderRadius: 8,
    border: '1px solid #e0e0e0',
    overflow: 'auto',
    maxHeight: '60vh',
    fontSize: 13,
    fontFamily: 'monospace',
  } as const;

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
          <QueryHistory entries={history} onSelect={handleHistorySelect} onClear={handleHistoryClear} />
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
                type="button"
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
                type="button"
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
              <div style={{ color: '#d32f2f', marginTop: 8, fontSize: 13 }}>⚠️ {parseResult.error}</div>
            )}
            {parseResult.valid && (
              <div style={{ color: '#388e3c', marginTop: 8, fontSize: 13 }}>
                ✓ Valid JSON ({parseResult.bytesParsed} bytes)
              </div>
            )}
            {hostError && (
              <div style={{ color: '#d32f2f', marginTop: 8, fontSize: 13 }}>⚠️ {hostError}</div>
            )}

            {parseResult.valid && parseResult.value != null && (
              <section style={{ marginTop: 24 }}>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <button type="button" onClick={() => setJsonTab('tree')} style={jsonTabStyle('tree')}>
                    Tree View
                  </button>
                  <button type="button" onClick={() => setJsonTab('formatted')} style={jsonTabStyle('formatted')}>
                    Formatted
                  </button>
                  <button type="button" onClick={() => setJsonTab('typescript')} style={jsonTabStyle('typescript')}>
                    TypeScript
                  </button>
                </div>

                {jsonTab === 'tree' && (
                  <JsonTreeView value={parseResult.value as Record<string, unknown>} title="JSON Tree" />
                )}

                {jsonTab === 'formatted' && <pre style={preStyle}>{stringifyJSON(parseResult.value, 2)}</pre>}

                {jsonTab === 'typescript' && (
                  <div>
                    <button
                      type="button"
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
                    {tsResult &&
                      (tsResult.valid ? (
                        <pre style={preStyle}>{tsResult.code}</pre>
                      ) : (
                        <div style={{ color: '#d32f2f', marginTop: 8, fontSize: 13 }}>⚠️ {tsResult.error}</div>
                      ))}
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
              // Remount when a preset/history entry changes the inputs so the panel picks them up.
              key={`${regexPattern}\u0000${regexFlags}\u0000${regexInput}`}
              initialPattern={regexPattern}
              initialFlags={regexFlags}
              initialInput={regexInput}
            />
          </section>
        )}

        {/* ── JSONPath tab ──────────────────────────────────────────────────── */}
        {mainTab === 'jsonpath' && (
          <section>
            <h2 style={{ fontSize: 18, marginBottom: 12, color: '#333' }}>JSONPath / jq Query</h2>
            {parseResult.valid && parseResult.value != null ? (
              <WebviewJsonPathPanel
                key={`${jsonpathMode}\u0000${jsonpathQuery}`}
                json={parseResult.value}
                initialQuery={jsonpathQuery}
                initialMode={jsonpathMode}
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
