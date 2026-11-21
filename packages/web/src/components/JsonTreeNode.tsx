/**
 * JSON tree node with depth coloring, expand/collapse,
 * and click-to-copy JSONPath/jq paths.
 */

import { createContext, useContext, useCallback, useMemo } from 'react';

interface TreeContextValue {
  expandedPaths: Set<string>;
  togglePath: (path: string) => void;
}

const TreeContext = createContext<TreeContextValue>({
  expandedPaths: new Set(),
  togglePath: () => {},
});

function useTreeContext() {
  return useContext(TreeContext);
}

const DEPTH_COLORS: { bg: string; border: string; text: string }[] = [
  { bg: '#f0f4ff', border: '#4a90d9', text: '#1a365d' },
  { bg: '#e8f5e9', border: '#4caf50', text: '#1b5e20' },
  { bg: '#fff3e0', border: '#ff9800', text: '#e65100' },
  { bg: '#fce4ec', border: '#e91e63', text: '#880e4f' },
  { bg: '#f3e5f5', border: '#9c27b0', text: '#4a148c' },
  { bg: '#e0f7fa', border: '#00bcd4', text: '#006064' },
];

function getDepthColor(depth: number) {
  if (depth < DEPTH_COLORS.length) {
    return DEPTH_COLORS[depth];
  }
  return DEPTH_COLORS[depth % DEPTH_COLORS.length];
}

interface JsonTreeNodeProps {
  value: unknown;
  name: string;
  depth: number;
  path: string;
}

function JsonTreeNode({ value, name, depth, path }: JsonTreeNodeProps) {
  const { expandedPaths, togglePath } = useTreeContext();
  const isExpanded = expandedPaths.has(path);

  const isExpandable = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);

  const color = getDepthColor(depth);

  const handleToggle = useCallback(() => {
    if (isExpandable) {
      togglePath(path);
    }
  }, [isExpandable, togglePath, path]);

  const handleCopyPath = useCallback(
    (e: React.MouseEvent, format: 'jsonpath' | 'jq') => {
      e.stopPropagation();
      let text: string;
      if (format === 'jsonpath') {
        text = path;
      } else {
        text = jsonPathToJq(path);
      }
      navigator.clipboard.writeText(text).catch(() => {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      });
    },
    [path],
  );

  if (!isExpandable) {
    return (
      <div
        style={{
          marginLeft: depth * 20,
          paddingLeft: 8,
          borderLeft: `3px solid ${color.border}`,
          background: color.bg,
          borderRadius: 4,
          marginBottom: 2,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 13,
          fontFamily: 'monospace',
          minHeight: 28,
        }}
      >
        <span style={{ color: '#666', minWidth: 60 }}>
          {name !== '$' ? `"${name}":` : ''}
        </span>
        <span style={{ color: color.text, fontWeight: 600 }}>
          {formatValue(value)}
        </span>
        <CopyButton path={path} onCopy={handleCopyPath} />
      </div>
    );
  }

  type Entry = [string, unknown];
  const entries: Entry[] = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v])
    : Object.entries(value as Record<string, unknown>);

  return (
    <div>
      <div
        style={{
          marginLeft: depth * 20,
          paddingLeft: 8,
          borderLeft: `3px solid ${color.border}`,
          background: color.bg,
          borderRadius: 4,
          marginBottom: 2,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 13,
          fontFamily: 'monospace',
          cursor: 'pointer',
          userSelect: 'none',
          minHeight: 28,
        }}
        onClick={handleToggle}
      >
        <span style={{ color: '#888', minWidth: 16 }}>
          {isExpanded ? '▼' : '▶'}
        </span>
        <span style={{ color: '#666', minWidth: 60 }}>
          {name !== '$' ? `"${name}":` : ''}
        </span>
        <span style={{ color: color.text, fontWeight: 600 }}>
          {isArray ? `[${(value as unknown[]).length}]` : `{${entries.length}}`}
        </span>
        <CopyButton path={path} onCopy={handleCopyPath} />
      </div>
      {isExpanded && (
        <div>
          {entries.map(([key, val], i) => (
            <JsonTreeNode
              key={`${key}-${i}`}
              value={val}
              name={key as string}
              depth={depth + 1}
              path={`${path}.${key}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface CopyButtonProps {
  path: string;
  onCopy: (e: React.MouseEvent, format: 'jsonpath' | 'jq') => void;
}

function CopyButton({ path, onCopy }: CopyButtonProps) {
  return (
    <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
      <button
        onClick={e => onCopy(e, 'jsonpath')}
        style={{
          background: 'transparent',
          border: '1px solid #ccc',
          borderRadius: 3,
          padding: '1px 6px',
          fontSize: 10,
          cursor: 'pointer',
          color: '#666',
        }}
        title="Copy JSONPath"
      >
        📋 Path
      </button>
      <button
        onClick={e => onCopy(e, 'jq')}
        style={{
          background: 'transparent',
          border: '1px solid #ccc',
          borderRadius: 3,
          padding: '1px 6px',
          fontSize: 10,
          cursor: 'pointer',
          color: '#666',
        }}
        title="Copy jq expression"
      >
        📋 jq
      </button>
    </div>
  );
}

function formatValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  return String(value);
}

/**
 * Convert a JSONPath expression to jq syntax.
 * e.g., "$.foo.bar[0].baz" -> ".foo.bar[0].baz"
 */
function jsonPathToJq(path: string): string {
  if (path === '$') return '.';
  let jq = path.startsWith('$') ? path.slice(1) : path;
  return jq;
}

export { TreeContext, JsonTreeNode };
export type { TreeContextValue };
