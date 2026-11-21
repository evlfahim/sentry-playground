/**
 * Query history component.
 *
 * Stores past queries (regex, JSONPath, jq) with timestamps and allows
 * re-running them by clicking.
 */

import { useState, useCallback, useRef, useEffect } from 'react';

export interface HistoryEntry {
  id: string;
  type: 'regex' | 'jsonpath' | 'jq' | 'json';
  label: string;
  query: string;
  timestamp: number;
  resultCount?: number;
}

interface QueryHistoryProps {
  /** Current history entries. */
  entries: HistoryEntry[];
  /** Callback when an entry is selected. */
  onSelect: (entry: HistoryEntry) => void;
  /** Callback to clear all history. */
  onClear: () => void;
  /** Maximum number of entries to display. */
  maxEntries?: number;
  /** Label for the section. */
  title?: string;
}

export default function QueryHistory({
  entries,
  onSelect,
  onClear,
  maxEntries = 50,
  title = 'Query History',
}: QueryHistoryProps) {
  const [expanded, setExpanded] = useState(true);
  const [filter, setFilter] = useState('');
  const [filteredEntries, setFilteredEntries] = useState(entries);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (filter) {
      setFilteredEntries(
        entries.filter(
          entry =>
            entry.label.toLowerCase().includes(filter.toLowerCase()) ||
            entry.query.toLowerCase().includes(filter.toLowerCase()),
        ),
      );
    } else {
      setFilteredEntries(entries);
    }
  }, [filter, entries]);

  const handleSelect = useCallback(
    (entry: HistoryEntry) => {
      onSelect(entry);
    },
    [onSelect],
  );

  const handleClear = useCallback(() => {
    onClear();
  }, [onClear]);

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const typeColors: Record<string, string> = {
    regex: '#e91e63',
    jsonpath: '#4caf50',
    jq: '#ff9800',
    json: '#2196f3',
  };

  const typeLabels: Record<string, string> = {
    regex: 'Regex',
    jsonpath: 'JSONPath',
    jq: 'jq',
    json: 'JSON',
  };

  return (
    <div
      style={{
        border: '1px solid #e0e0e0',
        borderRadius: 8,
        background: '#fafafa',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          background: '#f0f0f0',
          borderBottom: '1px solid #e0e0e0',
          cursor: 'pointer',
        }}
        onClick={() => setExpanded(!expanded)}
      >
        <span style={{ fontWeight: 600, fontSize: 13, color: '#333' }}>
          {title} ({entries.length})
        </span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                handleClear();
              }}
              style={{
                background: 'transparent',
                border: '1px solid #ccc',
                borderRadius: 3,
                padding: '2px 6px',
                fontSize: 11,
                cursor: 'pointer',
                color: '#666',
              }}
            >
              Clear
            </button>
          )}
          <span style={{ fontSize: 12, color: '#888' }}>{expanded ? '▼' : '▶'}</span>
        </div>
      </div>

      {expanded && (
        <div>
          {entries.length > 10 && (
            <div style={{ padding: '6px 12px' }}>
              <input
                type="text"
                value={filter}
                onChange={e => setFilter(e.target.value)}
                placeholder="Filter history..."
                style={{
                  width: '100%',
                  padding: '4px 8px',
                  border: '1px solid #ccc',
                  borderRadius: 4,
                  fontSize: 12,
                  fontFamily: 'monospace',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          )}
          <div
            ref={scrollRef}
            style={{
              maxHeight: 300,
              overflowY: 'auto',
              padding: '4px 0',
            }}
          >
            {filteredEntries.length === 0 ? (
              <div style={{ padding: '12px', textAlign: 'center', color: '#888', fontSize: 12 }}>
                No history yet
              </div>
            ) : (
              filteredEntries.slice(0, maxEntries).map(entry => (
                <div
                  key={entry.id}
                  onClick={() => handleSelect(entry)}
                  style={{
                    padding: '6px 12px',
                    cursor: 'pointer',
                    borderBottom: '1px solid #f0f0f0',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#f0f4ff')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 2,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: typeColors[entry.type] || '#888',
                      }}
                    />
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        color: typeColors[entry.type] || '#888',
                        textTransform: 'uppercase',
                      }}
                    >
                      {typeLabels[entry.type] || entry.type}
                    </span>
                    <span style={{ fontSize: 10, color: '#888' }}>{formatTime(entry.timestamp)}</span>
                    {entry.resultCount !== undefined && (
                      <span style={{ fontSize: 10, color: '#388e3c' }}>
                        {entry.resultCount} result{entry.resultCount !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontFamily: 'monospace',
                      color: '#333',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      paddingLeft: 16,
                    }}
                  >
                    {entry.query}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
