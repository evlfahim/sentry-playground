/**
 * JSON tree viewer component with depth coloring, expand/collapse,
 * and click-to-copy JSONPath/jq paths.
 */

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { JsonTreeNode, TreeContext, type PathFormat } from './JsonTreeNode';
import { copyText } from './clipboard';

interface JsonTreeViewProps {
  value: unknown;
  title?: string;
  defaultExpanded?: boolean;
}

/**
 * Expansion state is stored as a default plus the paths that differ from it,
 * so nodes that appear after the value changes (e.g. while typing) follow the
 * default instead of starting out in an arbitrary state.
 */
interface ExpansionState {
  expandedByDefault: boolean;
  toggled: Set<string>;
}

const ROOT_PATH = '$';

function initialState(defaultExpanded: boolean): ExpansionState {
  return defaultExpanded
    ? { expandedByDefault: true, toggled: new Set() }
    : { expandedByDefault: false, toggled: new Set([ROOT_PATH]) };
}

export default function JsonTreeView({
  value,
  title = 'JSON Tree',
  defaultExpanded = true,
}: JsonTreeViewProps) {
  const [expansion, setExpansion] = useState<ExpansionState>(() =>
    initialState(defaultExpanded),
  );
  const [status, setStatus] = useState('');
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (statusTimer.current) clearTimeout(statusTimer.current);
    },
    [],
  );

  const isExpanded = useCallback(
    (path: string) => expansion.expandedByDefault !== expansion.toggled.has(path),
    [expansion],
  );

  const togglePath = useCallback((path: string) => {
    setExpansion(prev => {
      const toggled = new Set(prev.toggled);
      if (toggled.has(path)) toggled.delete(path);
      else toggled.add(path);
      return { expandedByDefault: prev.expandedByDefault, toggled };
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setExpansion({ expandedByDefault: true, toggled: new Set() });
  }, []);

  const handleCollapseAll = useCallback(() => {
    // Keep the root open so the top-level entries stay visible.
    setExpansion({ expandedByDefault: false, toggled: new Set([ROOT_PATH]) });
  }, []);

  const copyPath = useCallback((text: string, format: PathFormat) => {
    const label = format === 'jsonpath' ? 'JSONPath' : 'jq path';
    void copyText(text).then(ok => {
      setStatus(ok ? `Copied ${label}: ${text}` : `Could not copy ${label}: ${text}`);
      if (statusTimer.current) clearTimeout(statusTimer.current);
      statusTimer.current = setTimeout(() => setStatus(''), 2500);
    });
  }, []);

  const contextValue = useMemo(
    () => ({ isExpanded, togglePath, copyPath }),
    [isExpanded, togglePath, copyPath],
  );

  if (value === null || value === undefined) {
    return (
      <div style={{ padding: 16, color: '#666', fontFamily: 'monospace' }}>
        No value to display
      </div>
    );
  }

  const toolbarButtonStyle = {
    background: '#f0f0f0',
    border: '1px solid #ccc',
    borderRadius: 4,
    padding: '4px 8px',
    fontSize: 11,
    cursor: 'pointer',
  } as const;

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
            gap: 8,
            marginBottom: 12,
            paddingBottom: 8,
            borderBottom: '1px solid #e0e0e0',
          }}
        >
          <h3 style={{ margin: 0, color: '#333', fontSize: 14 }}>{title}</h3>
          <span role="status" aria-live="polite" style={{ color: '#388e3c', fontSize: 11 }}>
            {status}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={handleExpandAll} style={toolbarButtonStyle}>
              Expand All
            </button>
            <button type="button" onClick={handleCollapseAll} style={toolbarButtonStyle}>
              Collapse All
            </button>
          </div>
        </div>
        <div role="tree" aria-label={title}>
          <JsonTreeNode value={value} depth={0} segments={[]} />
        </div>
      </div>
    </TreeContext.Provider>
  );
}
