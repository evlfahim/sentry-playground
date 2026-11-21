import { describe, it, expect, afterEach } from 'vitest';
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
    // Click to collapse
    const row = screen.getByText('"foo":');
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
    expect(screen.getByText('{}')).toBeTruthy();
  });

  it('renders empty array', () => {
    render(<JsonTreeView value={[]} />);
    expect(screen.getByText('[]')).toBeTruthy();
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
    expect(screen.getByText('"id":')).toBeTruthy();
    expect(screen.getByText('"name":')).toBeTruthy();
    expect(screen.getByText('"first"')).toBeTruthy();
    expect(screen.getByText('"second"')).toBeTruthy();
  });

  it('renders copy buttons', () => {
    render(<JsonTreeView value={{ foo: 'bar' }} />);
    expect(screen.getByTitle('Copy JSONPath')).toBeTruthy();
    expect(screen.getByTitle('Copy jq expression')).toBeTruthy();
  });
});
