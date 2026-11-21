/**
 * Component index – re-exports all UI components for the playground.
 */

export { default as FilterBar } from './FilterBar';
export { default as QueryHistory } from './QueryHistory';
export { default as ExamplePresets } from './ExamplePresets';
export { default as ResultPanel } from './ResultPanel';
export { default as RegexPanel } from './RegexPanel';
export { default as JsonPathPanel } from './JsonPathPanel';
export { default as JsonTreeView } from './JsonTreeView';
export { JsonTreeNode, TreeContext, getDepthColor, DEPTH_COLORS } from './JsonTreeNode';
export { copyText } from './clipboard';
export { toJsonPath, toJq, collectContainerPaths } from './jsonPaths';

export type { Preset } from './ExamplePresets';
export type { HistoryEntry } from './QueryHistory';
export type { ResultItem } from './ResultPanel';
export type { PathSegment } from './jsonPaths';
