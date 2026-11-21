/**
 * Example presets component.
 *
 * Provides a set of pre-built examples for regex, JSON, JSONPath, and jq
 * that users can click to load into the playground.
 */

import { useState, useCallback } from 'react';

export interface Preset {
  id: string;
  label: string;
  category: 'regex' | 'json' | 'jsonpath' | 'jq';
  /** For regex: the pattern */
  pattern?: string;
  /** For regex: the flags */
  flags?: string;
  /** For regex: sample input */
  input?: string;
  /** For JSON: the JSON string */
  json?: string;
  /** For JSONPath/jq: the query expression */
  query?: string;
  /** Description of what the preset does */
  description?: string;
}

const PRESETS: Preset[] = [
  // Regex presets
  {
    id: 'email',
    label: 'Email',
    category: 'regex',
    pattern: String.raw`^[\w.-]+@[\w.-]+\.[a-zA-Z]{2,}$`,
    flags: '',
    input: 'user@example.com\nsupport@company.org\ninvalid-email',
    description: 'Basic email validation',
  },
  {
    id: 'url',
    label: 'URL',
    category: 'regex',
    pattern: String.raw`^https?:\/\/(?:www\.)?[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_+.~#?&/=]*)$`,
    flags: '',
    input: 'https://example.com\nhttp://test.org/path?q=1\nnot-a-url',
    description: 'URL pattern matching',
  },
  {
    id: 'phone',
    label: 'Phone (US)',
    category: 'regex',
    pattern: String.raw`^(\+1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}$`,
    flags: '',
    input: '+1-555-123-4567\n(555) 123-4567\n5551234567\n555-12-3456',
    description: 'US phone number format',
  },
  {
    id: 'hex',
    label: 'Hex Color',
    category: 'regex',
    pattern: '^#?([a-fA-F0-9]{6}|[a-fA-F0-9]{3})$',
    flags: '',
    input: '#ff0000\n#fff\nFF00FF\n#gggggg',
    description: 'Hex color codes',
  },
  {
    id: 'ipv4',
    label: 'IPv4 Address',
    category: 'regex',
    pattern: String.raw`^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$`,
    flags: '',
    input: '192.168.1.1\n10.0.0.1\n256.1.1.1\n192.168.001.001',
    description: 'IPv4 address validation',
  },
  // JSON presets
  {
    id: 'user',
    label: 'User Profile',
    category: 'json',
    json: JSON.stringify(
      {
        id: 1,
        name: 'Alice Johnson',
        email: 'alice@example.com',
        age: 30,
        active: true,
        tags: ['developer', 'typescript'],
        address: {
          street: '123 Main St',
          city: 'Springfield',
          state: 'IL',
          zip: '62701',
        },
        preferences: {
          theme: 'dark',
          notifications: true,
        },
      },
      null,
      2,
    ),
    description: 'User profile with nested objects',
  },
  {
    id: 'products',
    label: 'Product Catalog',
    category: 'json',
    json: JSON.stringify(
      {
        store: {
          name: 'Tech Store',
          location: 'Online',
          products: [
            {
              id: 1,
              name: 'Laptop',
              price: 999.99,
              category: 'electronics',
              inStock: true,
              specs: {
                cpu: 'Intel i7',
                ram: '16GB',
                storage: '512GB SSD',
              },
            },
            {
              id: 2,
              name: 'Mouse',
              price: 29.99,
              category: 'accessories',
              inStock: true,
              specs: {
                type: 'wireless',
                dpi: 16000,
              },
            },
            {
              id: 3,
              name: 'Monitor',
              price: 449.99,
              category: 'electronics',
              inStock: false,
              specs: {
                size: '27 inch',
                resolution: '4K',
                refreshRate: 144,
              },
            },
          ],
        },
      },
      null,
      2,
    ),
    description: 'Product catalog with nested arrays and objects',
  },
  {
    id: 'api-response',
    label: 'API Response',
    category: 'json',
    json: JSON.stringify(
      {
        status: 200,
        data: {
          users: [
            { id: 1, name: 'Alice', role: 'admin' },
            { id: 2, name: 'Bob', role: 'user' },
            { id: 3, name: 'Charlie', role: 'user' },
          ],
          pagination: {
            page: 1,
            perPage: 10,
            total: 3,
            totalPages: 1,
          },
        },
        meta: {
          timestamp: '2024-01-15T10:30:00Z',
          request_id: 'abc123',
        },
      },
      null,
      2,
    ),
    description: 'Typical API response structure',
  },
  // JSONPath presets
  {
    id: 'jp-users',
    label: 'Get All Users',
    category: 'jsonpath',
    query: '$.data.users[*].name',
    description: 'Extract all user names',
  },
  {
    id: 'jp-electronics',
    label: 'Get Electronics',
    category: 'jsonpath',
    query: "$.store.products[?(@.category == 'electronics')].name",
    description: 'Filter products by category',
  },
  {
    id: 'jp-prices',
    label: 'Get All Prices',
    category: 'jsonpath',
    query: '$.store.products[*].price',
    description: 'Extract all product prices',
  },
  // jq presets
  {
    id: 'jq-users',
    label: 'Get All Users',
    category: 'jq',
    query: '.data.users[].name',
    description: 'Extract all user names',
  },
  {
    id: 'jq-electronics',
    label: 'Get Electronics',
    category: 'jq',
    query: '.store.products[] | select(.category == "electronics") | .name',
    description: 'Filter products by category',
  },
  {
    id: 'jq-prices',
    label: 'Get All Prices',
    category: 'jq',
    query: '.store.products[].price',
    description: 'Extract all product prices',
  },
];

interface ExamplePresetsProps {
  /** Callback when a preset is selected. */
  onSelect: (preset: Preset) => void;
  /** Currently selected category filter. */
  activeCategory: string;
  /** Callback to set the active category. */
  onCategoryChange: (category: string) => void;
}

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'regex', label: 'Regex' },
  { key: 'json', label: 'JSON' },
  { key: 'jsonpath', label: 'JSONPath' },
  { key: 'jq', label: 'jq' },
] as const;

const CATEGORY_COLORS: Record<string, string> = {
  regex: '#e91e63',
  json: '#2196f3',
  jsonpath: '#4caf50',
  jq: '#ff9800',
};

export default function ExamplePresets({ onSelect, activeCategory, onCategoryChange }: ExamplePresetsProps) {
  const [expanded, setExpanded] = useState(true);
  const [filter, setFilter] = useState('');
  const [filteredPresets, setFilteredPresets] = useState(PRESETS);

  const categories = CATEGORIES.map(cat => {
    const count = cat.key === 'all' ? PRESETS.length : PRESETS.filter(p => p.category === cat.key).length;
    return { ...cat, count };
  });

  const handleCategoryChange = useCallback(
    (category: string) => {
      onCategoryChange(category);
      if (category === 'all') {
        setFilteredPresets(PRESETS);
      } else {
        setFilteredPresets(PRESETS.filter(p => p.category === category));
      }
    },
    [onCategoryChange],
  );

  const handleFilterChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setFilter(value);
      const filtered = PRESETS.filter(p => {
        const matchesCategory = activeCategory === 'all' || p.category === activeCategory;
        const matchesFilter =
          !value ||
          p.label.toLowerCase().includes(value.toLowerCase()) ||
          (p.description && p.description.toLowerCase().includes(value.toLowerCase()));
        return matchesCategory && matchesFilter;
      });
      setFilteredPresets(filtered);
    },
    [activeCategory],
  );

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
          Example Presets ({PRESETS.length})
        </span>
        <span style={{ fontSize: 12, color: '#888' }}>{expanded ? '▼' : '▶'}</span>
      </div>

      {expanded && (
        <div>
          {/* Category tabs */}
          <div
            style={{
              display: 'flex',
              gap: 4,
              padding: '8px 12px',
              borderBottom: '1px solid #e0e0e0',
              flexWrap: 'wrap',
            }}
          >
            {categories.map(cat => (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleCategoryChange(cat.key)}
                style={{
                  padding: '4px 10px',
                  border: '1px solid #ccc',
                  borderRadius: 4,
                  background: activeCategory === cat.key ? CATEGORY_COLORS[cat.key] || '#4a90d9' : '#fff',
                  color: activeCategory === cat.key ? '#fff' : '#333',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: activeCategory === cat.key ? 600 : 400,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                {cat.label}
                <span
                  style={{
                    background: activeCategory === cat.key ? 'rgba(255,255,255,0.3)' : '#f0f0f0',
                    padding: '1px 5px',
                    borderRadius: 10,
                    fontSize: 10,
                  }}
                >
                  {cat.count}
                </span>
              </button>
            ))}
          </div>

          {/* Filter input */}
          <div style={{ padding: '6px 12px' }}>
            <input
              type="text"
              value={filter}
              onChange={handleFilterChange}
              placeholder="Search presets..."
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

          {/* Preset list */}
          <div style={{ maxHeight: 300, overflowY: 'auto', padding: '4px 0' }}>
            {filteredPresets.length === 0 ? (
              <div style={{ padding: '12px', textAlign: 'center', color: '#888', fontSize: 12 }}>
                No presets found
              </div>
            ) : (
              filteredPresets.map(preset => (
                <div
                  key={preset.id}
                  onClick={() => onSelect(preset)}
                  style={{
                    padding: '8px 12px',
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
                        background: CATEGORY_COLORS[preset.category] || '#888',
                      }}
                    />
                    <span style={{ fontSize: 13, fontWeight: 500, color: '#333' }}>{preset.label}</span>
                    <span
                      style={{
                        fontSize: 10,
                        color: CATEGORY_COLORS[preset.category] || '#888',
                        textTransform: 'uppercase',
                      }}
                    >
                      {preset.category}
                    </span>
                  </div>
                  {preset.description && (
                    <div
                      style={{
                        fontSize: 11,
                        color: '#666',
                        paddingLeft: 16,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {preset.description}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
