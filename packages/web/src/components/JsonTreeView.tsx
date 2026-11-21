/**
 * JSON tree viewer component with depth coloring, expand/collapse,
 * and click-to-copy JSONPath/jq paths.
 */

import { useState, useCallback, useMemo } from 'react';
import { JsonTreeNode, TreeContext } from './JsonTreeNode';

interface JsonTreeViewProps {
  value: unknown;
  title?: string;
  defaultExpanded?: boolean;
}

export default function JsonTreeView({
  value,
  title = 'JSON Tree',
  defaultExpanded = true,
}: JsonTreeViewProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => {
    if (defaultExpanded) {
      // Collect all paths for full expansion
      return collectAllPaths(value);
    }
    return new Set(['$']);
  });

  const togglePath = useCallback((path: string) => {
    setExpandedPaths(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setExpandedPaths(collectAllPaths(value));
  }, [value]);

  const handleCollapseAll = useCallback(() => {
    setExpandedPaths(new Set(['$']));
  }, []);

  const contextValue = useMemo(
    () => ({ expandedPaths, togglePath }),
    [expandedPaths, togglePath],
  );

  if (value === null || value === undefined) {
    return (
      <div style={{ padding: 16, color: '#666', fontFamily: 'monospace' }}>
        No value to display
      </div>
    );
  }

  return (
    <TreeContext.Provider value={contextValue}>
      <div
        style={{
          fontFamily: 'monospace',
          fontSize: 13,
          padding: 16,
          background: '#fafafa',
          borderRadius: 8,
          border: '1px solid #e0e0e0',
          maxHeight: '60vh',
          overflow: 'auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            paddingBottom: 8,
            borderBottom: '1px solid #e0e0e0',
          }}
        >
          <h3 style={{ margin: 0, color: '#333', fontSize: 14 }}>
            {title}
          </h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleExpandAll}
              style={{
                background: '#f0f0f0',
                border: '1px solid #ccc',
                borderRadius: 4,
                padding: '4px 8px',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              Expand All
            </button>
            <button
              onClick={handleCollapseAll}
              style={{
                background: '#f0f0f0',
                border: '1px solid #ccc',
                borderRadius: 4,
                padding: '4px 8px',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              Collapse All
            </button>
          </div>
        </div>
        <JsonTreeNode
          value={value}
          name="$"
          depth={0}
          path="$"
        />
      </div>
    </TreeContext.Provider>
  );
}

/**
 * Collect all paths in a JSON structure for full expansion.
 * Uses the same path format as JsonTreeNode: ${path}.${key} for all entries.
 */
function collectAllPaths(value: unknown, path: string = '$'): Set<string> {
  const paths = new Set<string>();
  if (value !== null && typeof value === 'object') {
    paths.add(path);
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        const childPath = `${path}.${String(index)}`;
        const childPaths = collectAllPaths(item, childPath);
        childPaths.forEach(p => paths.add(p));
      });
    } else {
      Object.entries(value as Record<string, unknown>).forEach(([key, val]) => {
        const childPath = `${path}.${key}`;
        const childPaths = collectAllPaths(val, childPath);
        childPaths.forEach(p => paths.add(p));
      });
    }
  }
  return paths;
}
