import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import JsonTreeView from './JsonTreeView';
import { DEPTH_COLORS } from './JsonTreeNode';

let writeText: ReturnType<typeof vi.fn>;
let originalClipboard: PropertyDescriptor | undefined;

beforeEach(() => {
  // Stub the Clipboard API on the navigator instance; works in happy-dom and jsdom
  // (older jsdom has no navigator.clipboard at all).
  writeText = vi.fn().mockResolvedValue(undefined);
  originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  } else {
    delete (navigator as { clipboard?: unknown }).clipboard;
  }
});

function rowFor(path: string): HTMLElement {
  const row = Array.from(document.querySelectorAll<HTMLElement>('[data-path]')).find(
    el => el.getAttribute('data-path') === path,
  );
  if (!row) throw new Error(`No row for ${path}`);
  return row;
}

function clickCopy(path: string, format: 'jsonpath' | 'jq') {
  const title = format === 'jsonpath' ? 'Copy JSONPath' : 'Copy jq expression';
  const button = Array.from(rowFor(path).querySelectorAll<HTMLButtonElement>('button')).find(
    b => b.title === title,
  );
  if (!button) throw new Error(`No ${format} button for ${path}`);
  fireEvent.click(button);
}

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

  it('renders array items with index labels', () => {
    render(<JsonTreeView value={['a', 'b', 'c']} />);
    expect(screen.getByText('[3]')).toBeTruthy();
    expect(screen.getByText('"a"')).toBeTruthy();
    expect(screen.getByText('"b"')).toBeTruthy();
    expect(screen.getByText('"c"')).toBeTruthy();
    expect(screen.getByText('0:')).toBeTruthy();
    expect(screen.getByText('2:')).toBeTruthy();
  });

  it('renders nested objects', () => {
    render(<JsonTreeView value={{ outer: { inner: 'value' } }} />);
    expect(screen.getByText('"outer":')).toBeTruthy();
    expect(screen.getByText('"inner":')).toBeTruthy();
    expect(screen.getByText('"value"')).toBeTruthy();
  });

  it('escapes string values', () => {
    render(<JsonTreeView value={{ quote: 'say "hi"' }} />);
    expect(screen.getByText('"say \\"hi\\""')).toBeTruthy();
  });

  it('toggles expand/collapse on object click', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    expect(screen.getByText('▼')).toBeTruthy();
    expect(screen.getByText('"bar"')).toBeTruthy();
    const row = screen.getByText('{1}');
    fireEvent.click(row);
    expect(screen.getByText('▶')).toBeTruthy();
    expect(screen.queryByText('"bar"')).toBeNull();
    fireEvent.click(row);
    expect(screen.getByText('▼')).toBeTruthy();
    expect(screen.getByText('"bar"')).toBeTruthy();
  });

  it('toggles with the keyboard and reports aria-expanded', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    const row = rowFor('$');
    expect(row.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(row, { key: ' ' });
    expect(row.getAttribute('aria-expanded')).toBe('true');
  });

  it('collapses only the clicked node', () => {
    render(<JsonTreeView value={{ a: { x: 1 }, b: { y: 2 } }} />);
    fireEvent.click(rowFor('$.a'));
    expect(screen.queryByText('"x":')).toBeNull();
    expect(screen.getByText('"y":')).toBeTruthy();
  });

  it('starts with only the root expanded when defaultExpanded is false', () => {
    render(<JsonTreeView value={{ foo: { bar: 'baz' } }} defaultExpanded={false} />);
    expect(screen.getByText('"foo":')).toBeTruthy();
    expect(screen.queryByText('"bar":')).toBeNull();
  });

  it('expand all expands collapsed tree', () => {
    render(<JsonTreeView value={{ foo: { bar: 'baz' } }} defaultExpanded={false} />);
    expect(screen.getByText('▶')).toBeTruthy();
    fireEvent.click(screen.getByText('Expand All'));
    expect(screen.queryAllByText('▶')).toHaveLength(0);
    expect(screen.getAllByText('▼')).toHaveLength(2);
    expect(screen.getByText('"baz"')).toBeTruthy();
  });

  it('collapse all collapses expanded tree but keeps the root open', () => {
    render(<JsonTreeView value={{ foo: { bar: 'baz' } }} />);
    expect(screen.getAllByText('▼')).toHaveLength(2);
    fireEvent.click(screen.getByText('Collapse All'));
    expect(screen.getAllByText('▼')).toHaveLength(1);
    expect(screen.getAllByText('▶')).toHaveLength(1);
    expect(screen.getByText('"foo":')).toBeTruthy();
    expect(screen.queryByText('"baz"')).toBeNull();
  });

  it('expands nodes added after the value changes', () => {
    const { rerender } = render(<JsonTreeView value={{ a: 1 }} />);
    rerender(<JsonTreeView value={{ a: 1, b: { c: 'new' } }} />);
    expect(screen.getByText('"new"')).toBeTruthy();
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
    expect(screen.getByText('{0}')).toBeTruthy();
  });

  it('renders empty array', () => {
    render(<JsonTreeView value={[]} />);
    expect(screen.getByText('[0]')).toBeTruthy();
  });

  it('renders deeply nested values', () => {
    render(
      <JsonTreeView value={{ level1: { level2: { level3: { value: 'deep' } } } }} />,
    );
    expect(screen.getByText('"level1":')).toBeTruthy();
    expect(screen.getByText('"level2":')).toBeTruthy();
    expect(screen.getByText('"level3":')).toBeTruthy();
    expect(screen.getByText('"deep"')).toBeTruthy();
  });

  it('colors rows by depth', () => {
    render(<JsonTreeView value={{ a: { b: { c: 1 } } }} />);
    expect(rowFor('$').getAttribute('data-depth')).toBe('0');
    expect(rowFor('$.a').getAttribute('data-depth')).toBe('1');
    expect(rowFor('$.a.b').getAttribute('data-depth')).toBe('2');
    expect(rowFor('$.a.b.c').getAttribute('data-depth')).toBe('3');
    const backgrounds = ['$', '$.a', '$.a.b', '$.a.b.c'].map(p => rowFor(p).style.backgroundColor);
    expect(new Set(backgrounds).size).toBe(4);
    expect(DEPTH_COLORS.length).toBeGreaterThanOrEqual(4);
  });

  it('renders mixed array with objects when expanded', () => {
    render(
      <JsonTreeView
        value={[
          { id: 1, name: 'first' },
          { id: 2, name: 'second' },
        ]}
        defaultExpanded={true}
      />,
    );
    expect(screen.getByText('[2]')).toBeTruthy();
    expect(screen.getByText('"first"')).toBeTruthy();
    expect(screen.getByText('"second"')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('renders copy buttons on every node', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    expect(screen.getAllByTitle('Copy JSONPath')).toHaveLength(2);
    expect(screen.getAllByTitle('Copy jq expression')).toHaveLength(2);
  });

  it('copies the root JSONPath and jq path', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    clickCopy('$', 'jsonpath');
    expect(writeText).toHaveBeenLastCalledWith('$');
    clickCopy('$', 'jq');
    expect(writeText).toHaveBeenLastCalledWith('.');
  });

  it('copies child paths in both syntaxes', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    clickCopy('$.foo', 'jsonpath');
    expect(writeText).toHaveBeenLastCalledWith('$.foo');
    clickCopy('$.foo', 'jq');
    expect(writeText).toHaveBeenLastCalledWith('.foo');
  });

  it('copies array index and quoted key paths', () => {
    render(<JsonTreeView value={{ items: [{ 'first name': 'Ada' }] }} />);
    const path = "$.items[0]['first name']";
    clickCopy(path, 'jsonpath');
    expect(writeText).toHaveBeenLastCalledWith(path);
    clickCopy(path, 'jq');
    expect(writeText).toHaveBeenLastCalledWith('.items[0]["first name"]');
  });

  it('does not toggle the node when a copy button is clicked', () => {
    render(<JsonTreeView value={{ foo: { bar: 1 } }} />);
    clickCopy('$.foo', 'jsonpath');
    expect(rowFor('$.foo').getAttribute('aria-expanded')).toBe('true');
  });

  it('announces a successful copy', async () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    clickCopy('$.foo', 'jq');
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Copied jq path: .foo');
    });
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
    expect(screen.getAllByText('[2]')).toHaveLength(3);
  });
});
