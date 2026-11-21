/**
 * Live result panel component.
 *
 * Displays query results with filtering, sorting, and copy functionality.
 */

import { useState, useCallback, useMemo } from 'react';
import { copyText } from './clipboard';

export interface ResultItem {
  id: string;
  label?: string;
  value: string;
  metadata?: Record<string, string>;
}

interface ResultPanelProps {
  /** Title for the panel. */
  title: string;
  /** Result items to display. */
  items: ResultItem[];
  /** Loading state. */
  loading?: boolean;
  /** Error message. */
  error?: string;
  /** Whether to show a filter bar. */
  showFilter?: boolean;
  /** Maximum number of items to display (pagination). */
  maxItems?: number;
  /** Callback when an item is clicked. */
  onItemSelect?: (item: ResultItem) => void;
}

export default function ResultPanel({
  title,
  items,
  loading = false,
  error,
  showFilter = true,
  maxItems = 100,
  onItemSelect,
}: ResultPanelProps) {
  const [filter, setFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    if (!filter) return items;
    return items.filter(
      item =>
        item.label?.toLowerCase().includes(filter.toLowerCase()) ||
        item.value.toLowerCase().includes(filter.toLowerCase()) ||
        Object.values(item.metadata || {}).some(v => v.toLowerCase().includes(filter.toLowerCase())),
    );
  }, [items, filter]);

  const displayItems = filteredItems.slice(0, maxItems);

  const handleCopy = useCallback(
    async (item: ResultItem, e: React.MouseEvent) => {
      e.stopPropagation();
      const success = await copyText(item.value);
      if (success) {
        setCopiedId(item.id);
        setTimeout(() => setCopiedId(null), 1500);
      }
    },
    [],
  );

  const handleItemClick = useCallback(
    (item: ResultItem) => {
      onItemSelect?.(item);
    },
    [onItemSelect],
  );

  if (loading) {
    return (
      <div
        style={{
          padding: 24,
          textAlign: 'center',
          color: '#888',
          fontSize: 13,
        }}
      >
        <div style={{ marginBottom: 8 }}>⏳</div>
        <div>Processing...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          padding: 16,
          background: '#fff3f3',
          border: '1px solid #ffcdd2',
          borderRadius: 6,
          color: '#d32f2f',
          fontSize: 13,
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ Error</div>
        <div>{error}</div>
      </div>
    );
  }

  return (
    <div
      style={{
        border: '1px solid #e0e0e0',
        borderRadius: 8,
        background: '#fafafa',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          background: '#f0f0f0',
          borderBottom: '1px solid #e0e0e0',
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 13, color: '#333' }}>
          {title}
        </span>
        <span style={{ fontSize: 11, color: '#888' }}>
          {filteredItems.length} result{filteredItems.length !== 1 ? 's' : ''}
          {filter && ` (${filteredItems.length} shown)`}
        </span>
      </div>

      {/* Filter */}
      {showFilter && filteredItems.length > 5 && (
        <div style={{ padding: '6px 12px' }}>
          <input
            type="text"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder="Filter results..."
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

      {/* Results */}
      <div style={{ maxHeight: 400, overflowY: 'auto' }}>
        {displayItems.length === 0 ? (
          <div style={{ padding: '16px', textAlign: 'center', color: '#888', fontSize: 12 }}>
            {filter ? 'No matching results' : 'No results'}
          </div>
        ) : (
          displayItems.map(item => (
            <div
              key={item.id}
              onClick={() => handleItemClick(item)}
              style={{
                padding: '8px 12px',
                borderBottom: '1px solid #f0f0f0',
                cursor: onItemSelect ? 'pointer' : 'default',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = '#f0f4ff')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              {item.label && (
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: '#4a90d9',
                    marginBottom: 2,
                  }}
                >
                  {item.label}
                </div>
              )}
              <div
                style={{
                  fontSize: 12,
                  fontFamily: 'monospace',
                  color: '#333',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span style={{ flex: 1 }}>{item.value}</span>
                <button
                  type="button"
                  onClick={e => handleCopy(item, e)}
                  style={{
                    background: copiedId === item.id ? '#e8f5e9' : 'transparent',
                    border: '1px solid #ccc',
                    borderRadius: 3,
                    padding: '2px 6px',
                    fontSize: 10,
                    cursor: 'pointer',
                    color: copiedId === item.id ? '#388e3c' : '#666',
                    whiteSpace: 'nowrap',
                  }}
                  title="Copy to clipboard"
                >
                  {copiedId === item.id ? '✓ Copied' : '📋 Copy'}
                </button>
              </div>
              {item.metadata && Object.keys(item.metadata).length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    marginTop: 4,
                    paddingLeft: 16,
                    flexWrap: 'wrap',
                  }}
                >
                  {Object.entries(item.metadata).map(([key, value]) => (
                    <span
                      key={key}
                      style={{
                        fontSize: 10,
                        color: '#888',
                        background: '#f0f0f0',
                        padding: '1px 6px',
                        borderRadius: 3,
                      }}
                    >
                      {key}: {value}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
