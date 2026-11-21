/**
 * Filter/search bar component.
 *
 * Provides a text input that filters a list of items by substring match.
 * Returns the filtered list and the current filter text.
 */

import { useState, useCallback, useRef, useEffect } from 'react';

interface FilterBarProps<T> {
  /** Items to filter. */
  items: T[];
  /** Function to extract the searchable string from an item. */
  getText: (item: T) => string;
  /** Callback when the filtered list changes. */
  onFilterChange: (filtered: T[], query: string) => void;
  /** Placeholder text for the input. */
  placeholder?: string;
  /** Initial filter text. */
  initialQuery?: string;
  /** Minimum number of characters before filtering starts. */
  minChars?: number;
  /** CSS class or style overrides. */
  className?: string;
}

export default function FilterBar<T>({
  items,
  getText,
  onFilterChange,
  placeholder = 'Filter…',
  initialQuery = '',
  minChars = 1,
}: FilterBarProps<T>) {
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setQuery(value);
      const filtered =
        value.length >= minChars
          ? items.filter(item => getText(item).toLowerCase().includes(value.toLowerCase()))
          : items;
      onFilterChange(filtered, value);
    },
    [items, getText, minChars, onFilterChange],
  );

  const handleClear = useCallback(() => {
    setQuery('');
    onFilterChange(items, '');
    inputRef.current?.focus();
  }, [items, onFilterChange]);

  const count = query.length >= minChars ? items.length : items.length;
  const filteredCount =
    query.length >= minChars
      ? items.filter(item => getText(item).toLowerCase().includes(query.toLowerCase())).length
      : items.length;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 12px',
        background: '#f7f8fa',
        borderRadius: 6,
        border: '1px solid #e0e0e0',
        marginBottom: 12,
      }}
    >
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={handleInputChange}
        placeholder={placeholder}
        style={{
          flex: 1,
          padding: '6px 10px',
          border: '1px solid #ccc',
          borderRadius: 4,
          fontSize: 13,
          fontFamily: 'monospace',
          outline: 'none',
        }}
        aria-label="Filter results"
      />
      {query && (
        <button
          type="button"
          onClick={handleClear}
          style={{
            background: 'transparent',
            border: '1px solid #ccc',
            borderRadius: 4,
            padding: '4px 8px',
            cursor: 'pointer',
            fontSize: 12,
            color: '#666',
          }}
          title="Clear filter"
        >
          ✕
        </button>
      )}
      <span
        style={{
          fontSize: 11,
          color: '#888',
          whiteSpace: 'nowrap',
        }}
      >
        {filteredCount}/{count}
      </span>
    </div>
  );
}
