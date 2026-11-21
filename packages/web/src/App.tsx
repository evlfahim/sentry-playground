import { useState, useCallback } from 'react';
import { parseJSON, stringifyJSON, convertToTypeScript } from '@sentry-playground/core';
import JsonTreeView from './components/JsonTreeView';

export function App() {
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
  const [parseResult, setParseResult] = useState(() =>
    parseJSON(jsonInput),
  );
  const [activeTab, setActiveTab] = useState<'tree' | 'formatted' | 'typescript'>('tree');
  const [tsResult, setTsResult] = useState<{ valid: boolean; code?: string; error?: string } | null>(null);
  const [tsGenerating, setTsGenerating] = useState(false);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setJsonInput(value);
    setParseResult(parseJSON(value));
  }, []);

  const handleFormat = useCallback(() => {
    if (parseResult.valid && parseResult.value) {
      const formatted = stringifyJSON(parseResult.value, 2);
      setJsonInput(formatted);
      setParseResult(parseJSON(formatted));
    }
  }, [parseResult]);

  const handleMinify = useCallback(() => {
    if (parseResult.valid && parseResult.value) {
      const minified = stringifyJSON(parseResult.value);
      setJsonInput(minified);
      setParseResult(parseJSON(minified));
    }
  }, [parseResult]);

  const handleConvertToTS = useCallback(async () => {
    if (!parseResult.valid || !parseResult.value) return;
    setTsGenerating(true);
    setTsResult(null);
    try {
      const result = await convertToTypeScript(parseResult.value, { name: 'Root' });
      setTsResult(result);
    } catch {
      setTsResult({ valid: false, error: 'Conversion failed' });
    } finally {
      setTsGenerating(false);
    }
  }, [parseResult]);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <h1>sentry-playground</h1>
      <p>Local-first, DoS-safe regex and JSON playground.</p>

      <section style={{ marginBottom: 24 }}>
        <h2>JSON Input</h2>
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
          onChange={handleInputChange}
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
      </section>

      {parseResult.valid && parseResult.value != null && (
        <section>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button
              onClick={() => setActiveTab('tree')}
              style={{
                padding: '6px 12px',
                background: activeTab === 'tree' ? '#4a90d9' : '#f0f0f0',
                color: activeTab === 'tree' ? 'white' : '#333',
                border: '1px solid #ccc',
                borderRadius: 4,
                cursor: 'pointer',
              }}
            >
              Tree View
            </button>
            <button
              onClick={() => setActiveTab('formatted')}
              style={{
                padding: '6px 12px',
                background: activeTab === 'formatted' ? '#4a90d9' : '#f0f0f0',
                color: activeTab === 'formatted' ? 'white' : '#333',
                border: '1px solid #ccc',
                borderRadius: 4,
                cursor: 'pointer',
              }}
            >
              Formatted
            </button>
            <button
              onClick={() => setActiveTab('typescript')}
              style={{
                padding: '6px 12px',
                background: activeTab === 'typescript' ? '#4a90d9' : '#f0f0f0',
                color: activeTab === 'typescript' ? 'white' : '#333',
                border: '1px solid #ccc',
                borderRadius: 4,
                cursor: 'pointer',
              }}
            >
              TypeScript
            </button>
          </div>

          {activeTab === 'tree' && (
            <JsonTreeView value={parseResult.value as Record<string, unknown>} title="JSON Tree" />
          )}

          {activeTab === 'formatted' && (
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

          {activeTab === 'typescript' && (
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
    </main>
  );
}
