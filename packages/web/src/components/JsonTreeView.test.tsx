import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import JsonTreeView from './JsonTreeView';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('JsonTreeView', () => {
  it('renders the title', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} title="My JSON" />);
    expect(screen.getByText('My JSON')).toBeTruthy();
  });

  it('renders null value message', () => {
    render(<JsonTreeView value={null} />);
    expect(screen.getByText('No value to display')).toBeTruthy();
  });

  it('renders undefined value message', () => {
    render(<JsonTreeView value={undefined} />);
    expect(screen.getByText('No value to display')).toBeTruthy();
  });

  it('renders object properties', () => {
    render(<JsonTreeView value={{ name: 'test', count: 42 }} />);
    expect(screen.getByText('"name":')).toBeTruthy();
    expect(screen.getByText('"count":')).toBeTruthy();
    expect(screen.getByText('"test"')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
  });

  it('renders array items', () => {
    render(<JsonTreeView value={['a', 'b', 'c']} />);
    expect(screen.getByText('[3]')).toBeTruthy();
    expect(screen.getByText('"a"')).toBeTruthy();
    expect(screen.getByText('"b"')).toBeTruthy();
    expect(screen.getByText('"c"')).toBeTruthy();
  });

  it('renders nested objects', () => {
    render(<JsonTreeView value={{ outer: { inner: 'value' } }} />);
    expect(screen.getByText('"outer":')).toBeTruthy();
    expect(screen.getByText('"inner":')).toBeTruthy();
    expect(screen.getByText('"value"')).toBeTruthy();
  });

  it('toggles expand/collapse on object click', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    // Initially expanded - should see ▼
    expect(screen.getByText('▼')).toBeTruthy();
    // Click on the expandable row (the one with the arrow and {1})
    const row = screen.getByText('{1}');
    fireEvent.click(row);
    // After collapse, should see ▶
    expect(screen.getByText('▶')).toBeTruthy();
    // Click again to expand
    fireEvent.click(row);
    expect(screen.getByText('▼')).toBeTruthy();
  });

  it('expand all button exists', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} defaultExpanded={false} />);
    expect(screen.getByText('Expand All')).toBeTruthy();
  });

  it('collapse all button exists', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    expect(screen.getByText('Collapse All')).toBeTruthy();
  });

  it('renders boolean values', () => {
    render(<JsonTreeView value={{ active: true, disabled: false }} />);
    expect(screen.getByText('true')).toBeTruthy();
    expect(screen.getByText('false')).toBeTruthy();
  });

  it('renders null values', () => {
    render(<JsonTreeView value={{ nothing: null }} />);
    expect(screen.getByText('null')).toBeTruthy();
  });

  it('renders number values', () => {
    render(<JsonTreeView value={{ pi: 3.14, big: 1000000 }} />);
    expect(screen.getByText('3.14')).toBeTruthy();
    expect(screen.getByText('1000000')).toBeTruthy();
  });

  it('renders empty object', () => {
    render(<JsonTreeView value={{}} />);
    // Empty object shows {0} (0 keys)
    expect(screen.getByText('{0}')).toBeTruthy();
  });

  it('renders empty array', () => {
    render(<JsonTreeView value={[]} />);
    // Empty array shows [0] (0 items)
    expect(screen.getByText('[0]')).toBeTruthy();
  });

  it('renders deeply nested values', () => {
    render(
      <JsonTreeView
        value={{
          level1: {
            level2: {
              level3: {
                value: 'deep',
              },
            },
          },
        }}
      />
    );
    expect(screen.getByText('"level1":')).toBeTruthy();
    expect(screen.getByText('"level2":')).toBeTruthy();
    expect(screen.getByText('"level3":')).toBeTruthy();
    expect(screen.getByText('"deep"')).toBeTruthy();
  });

  it('renders mixed array with objects when expanded', () => {
    render(
      <JsonTreeView
        value={[
          { id: 1, name: 'first' },
          { id: 2, name: 'second' },
        ]}
        defaultExpanded={true}
      />
    );
    expect(screen.getByText('[2]')).toBeTruthy();
    // Array items are expanded by default, so nested content should be visible
    // Check for the primitive values which are unambiguous
    expect(screen.getByText('"first"')).toBeTruthy();
    expect(screen.getByText('"second"')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('renders copy buttons', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    // Each node has copy buttons, so we expect multiple
    const buttons = screen.getAllByTitle('Copy JSONPath');
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    const jqButtons = screen.getAllByTitle('Copy jq expression');
    expect(jqButtons.length).toBeGreaterThanOrEqual(2);
  });

  it('copy button copies JSONPath to clipboard', async () => {
    const writeTextMock = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    // Click the first "Copy JSONPath" button (the root node)
    const buttons = screen.getAllByTitle('Copy JSONPath');
    fireEvent.click(buttons[0]);
    expect(writeTextMock).toHaveBeenCalledWith('$');
    writeTextMock.mockRestore();
  });

  it('copy button copies jq expression', async () => {
    const writeTextMock = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    // Click the first "Copy jq expression" button (the root node)
    const buttons = screen.getAllByTitle('Copy jq expression');
    fireEvent.click(buttons[0]);
    expect(writeTextMock).toHaveBeenCalledWith('.');
    writeTextMock.mockRestore();
  });

  it('copy button on child node copies correct path', async () => {
    const writeTextMock = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    // Click the "Copy JSONPath" button on the "foo" child node
    const buttons = screen.getAllByTitle('Copy JSONPath');
    // The second button should be for the "foo" child node
    fireEvent.click(buttons[1]);
    expect(writeTextMock).toHaveBeenCalledWith('$.foo');
    writeTextMock.mockRestore();
  });

  it('expand all expands collapsed tree', () => {
    render(<JsonTreeView value={{ foo: { bar: 'baz' } }} defaultExpanded={false} />);
    // Initially collapsed - should see ▶
    expect(screen.getByText('▶')).toBeTruthy();
    // Click expand all
    fireEvent.click(screen.getByText('Expand All'));
    // Now should see ▼ (expanded) - there may be multiple ▼ but at least one
    const arrows = screen.queryAllByText('▼');
    expect(arrows.length).toBeGreaterThanOrEqual(1);
  });

  it('collapse all collapses expanded tree', () => {
    render(<JsonTreeView value={{ foo: { bar: 'baz' } }} />);
    // Initially expanded - should see ▼
    const arrows = screen.queryAllByText('▼');
    expect(arrows.length).toBeGreaterThanOrEqual(1);
    // Click collapse all
    fireEvent.click(screen.getByText('Collapse All'));
    // Now should see ▶ (collapsed)
    const collapsedArrows = screen.queryAllByText('▶');
    expect(collapsedArrows.length).toBeGreaterThanOrEqual(1);
  });

  it('renders array of primitives', () => {
    render(<JsonTreeView value={[1, 'two', true, null]} />);
    expect(screen.getByText('[4]')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('"two"')).toBeTruthy();
    expect(screen.getByText('true')).toBeTruthy();
    expect(screen.getByText('null')).toBeTruthy();
  });

  it('renders nested arrays', () => {
    render(<JsonTreeView value={{ items: [[1, 2], [3, 4]] }} />);
    expect(screen.getByText('"items":')).toBeTruthy();
    // There are three [2] arrays: outer items + 2 inner arrays
    const arrayLabels = screen.getAllByText('[2]');
    expect(arrayLabels.length).toBe(3);
  });
});
