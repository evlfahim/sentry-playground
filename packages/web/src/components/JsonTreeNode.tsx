/**
 * JSON tree node with depth coloring, expand/collapse,
 * and click-to-copy JSONPath/jq paths.
 */

import { createContext, useContext, useCallback } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { toJsonPath, toJq, type PathSegment } from './jsonPaths';

export type PathFormat = 'jsonpath' | 'jq';

interface TreeContextValue {
  isExpanded: (path: string) => boolean;
  togglePath: (path: string) => void;
  copyPath: (text: string, format: PathFormat) => void;
}

const TreeContext = createContext<TreeContextValue>({
  isExpanded: () => false,
  togglePath: () => {},
  copyPath: () => {},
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
  return DEPTH_COLORS[depth % DEPTH_COLORS.length];
}

interface JsonTreeNodeProps {
  value: unknown;
  /** Key in the parent object, index in the parent array, or undefined for the root. */
  name?: PathSegment;
  depth: number;
  segments: PathSegment[];
}

function JsonTreeNode({ value, name, depth, segments }: JsonTreeNodeProps) {
  const { isExpanded: isPathExpanded, togglePath, copyPath } = useTreeContext();
  const path = toJsonPath(segments);
  const isExpandable = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);
  const isExpanded = isExpandable && isPathExpanded(path);
  const color = getDepthColor(depth);

  const handleToggle = useCallback(() => {
    if (isExpandable) togglePath(path);
  }, [isExpandable, togglePath, path]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleToggle();
      }
    },
    [handleToggle],
  );

  const handleCopy = useCallback(
    (e: MouseEvent, format: PathFormat) => {
      e.stopPropagation();
      copyPath(format === 'jsonpath' ? path : toJq(segments), format);
    },
    [copyPath, path, segments],
  );

  const rowStyle = {
    marginLeft: depth * 20,
    paddingLeft: 8,
    borderLeft: `3px solid ${color.border}`,
    backgroundColor: color.bg,
    borderRadius: 4,
    marginBottom: 2,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    fontFamily: 'monospace',
    minHeight: 28,
  } as const;

  const label =
    name === undefined ? null : (
      <span style={{ color: '#666', minWidth: 60 }}>
        {typeof name === 'number' ? `${name}:` : `${JSON.stringify(name)}:`}
      </span>
    );

  if (!isExpandable) {
    return (
      <div
        role="treeitem"
        aria-level={depth + 1}
        data-depth={depth}
        data-path={path}
        style={rowStyle}
      >
        {label}
        <span style={{ color: color.text, fontWeight: 600 }}>{formatValue(value)}</span>
        <CopyButtons onCopy={handleCopy} />
      </div>
    );
  }

  const entries: [PathSegment, unknown][] = isArray
    ? (value as unknown[]).map((item, index) => [index, item])
    : Object.entries(value as Record<string, unknown>);

  return (
    <div role="group">
      <div
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={isExpanded}
        tabIndex={0}
        data-depth={depth}
        data-path={path}
        style={{ ...rowStyle, cursor: 'pointer', userSelect: 'none' }}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
      >
        <span style={{ color: '#888', minWidth: 16 }}>{isExpanded ? '▼' : '▶'}</span>
        {label}
        <span style={{ color: color.text, fontWeight: 600 }}>
          {isArray ? `[${entries.length}]` : `{${entries.length}}`}
        </span>
        <CopyButtons onCopy={handleCopy} />
      </div>
      {isExpanded &&
        entries.map(([key, item]) => (
          <JsonTreeNode
            key={String(key)}
            value={item}
            name={key}
            depth={depth + 1}
            segments={[...segments, key]}
          />
        ))}
    </div>
  );
}

const copyButtonStyle = {
  background: 'transparent',
  border: '1px solid #ccc',
  borderRadius: 3,
  padding: '1px 6px',
  fontSize: 10,
  cursor: 'pointer',
  color: '#666',
} as const;

interface CopyButtonsProps {
  onCopy: (e: MouseEvent, format: PathFormat) => void;
}

function CopyButtons({ onCopy }: CopyButtonsProps) {
  return (
    <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
      <button
        type="button"
        onClick={e => onCopy(e, 'jsonpath')}
        style={copyButtonStyle}
        title="Copy JSONPath"
      >
        📋 Path
      </button>
      <button
        type="button"
        onClick={e => onCopy(e, 'jq')}
        style={copyButtonStyle}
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
  if (typeof value === 'string') return JSON.stringify(value);
  return String(value);
}

export { TreeContext, JsonTreeNode, getDepthColor, DEPTH_COLORS };
export type { TreeContextValue };
