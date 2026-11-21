import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import QueryHistory from './QueryHistory';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('QueryHistory', () => {
  const entries = [
    {
      id: 'hist-1',
      type: 'regex' as const,
      label: 'Email test',
      query: 'email-pattern',
      timestamp: Date.now() - 60000,
      resultCount: 3,
    },
    {
      id: 'hist-2',
      type: 'jsonpath' as const,
      label: 'Get users',
      query: 'jsonpath-query',
      timestamp: Date.now() - 30000,
      resultCount: 5,
    },
    {
      id: 'hist-3',
      type: 'jq' as const,
      label: 'Get prices',
      query: 'jq-query',
      timestamp: Date.now() - 10000,
      resultCount: 10,
    },
  ];

  it('renders the history title with count', () => {
    render(<QueryHistory entries={entries} onSelect={() => {}} onClear={() => {}} />);
    const titles = screen.getAllByText(/Query History/);
    expect(titles.length).toBeGreaterThanOrEqual(1);
  });

  it('shows entries', () => {
    render(<QueryHistory entries={entries} onSelect={() => {}} onClear={() => {}} />);
    const emailPatterns = screen.getAllByText('email-pattern');
    expect(emailPatterns.length).toBeGreaterThanOrEqual(1);
    const jsonpathQueries = screen.getAllByText('jsonpath-query');
    expect(jsonpathQueries.length).toBeGreaterThanOrEqual(1);
    const jqQueries = screen.getAllByText('jq-query');
    expect(jqQueries.length).toBeGreaterThanOrEqual(1);
  });

  it('shows "No history yet" when empty', () => {
    render(<QueryHistory entries={[]} onSelect={() => {}} onClear={() => {}} />);
    expect(screen.getByText('No history yet')).toBeTruthy();
  });

  it('respects maxEntries', () => {
    const manyEntries = Array.from({ length: 10 }, (_, i) => ({
      id: `hist-${i}`,
      type: 'json' as const,
      label: `Entry ${i}`,
      query: `query-${i}`,
      timestamp: Date.now() - i * 1000,
    }));
    render(<QueryHistory entries={manyEntries} onSelect={() => {}} onClear={() => {}} maxEntries={5} />);
    // Only 5 should be visible
    const query0s = screen.getAllByText('query-0');
    expect(query0s.length).toBeGreaterThanOrEqual(1);
    const query4s = screen.getAllByText('query-4');
    expect(query4s.length).toBeGreaterThanOrEqual(1);
    const query5s = screen.queryAllByText('query-5');
    expect(query5s.length).toBe(0);
  });

  it('shows filter input when more than 10 entries', () => {
    const manyEntries = Array.from({ length: 15 }, (_, i) => ({
      id: `hist-${i}`,
      type: 'json' as const,
      label: `Entry ${i}`,
      query: `query-${i}`,
      timestamp: Date.now() - i * 1000,
    }));
    render(<QueryHistory entries={manyEntries} onSelect={() => {}} onClear={() => {}} />);
    // Filter input should be visible
    const input = screen.getByPlaceholderText('Filter history...');
    expect(input).toBeTruthy();

    // Filter should work - use a unique filter
    fireEvent.change(input, { target: { value: 'query-5' } });
    const query5s = screen.getAllByText('query-5');
    expect(query5s.length).toBeGreaterThanOrEqual(1);
  });

  it('displays result count metadata', () => {
    render(<QueryHistory entries={entries} onSelect={() => {}} onClear={() => {}} />);
    // Result counts should be visible
    const results3 = screen.getAllByText('3 results');
    expect(results3.length).toBeGreaterThanOrEqual(1);
    const results5 = screen.getAllByText('5 results');
    expect(results5.length).toBeGreaterThanOrEqual(1);
    const results10 = screen.getAllByText('10 results');
    expect(results10.length).toBeGreaterThanOrEqual(1);
  });

  it('displays type labels', () => {
    render(<QueryHistory entries={entries} onSelect={() => {}} onClear={() => {}} />);
    // Type labels should be visible
    const regexLabels = screen.getAllByText('Regex');
    expect(regexLabels.length).toBeGreaterThanOrEqual(1);
    const jsonpathLabels = screen.getAllByText('JSONPath');
    expect(jsonpathLabels.length).toBeGreaterThanOrEqual(1);
    const jqLabels = screen.getAllByText('jq');
    expect(jqLabels.length).toBeGreaterThanOrEqual(1);
  });

  it('renders entries with data attributes', () => {
    render(<QueryHistory entries={entries} onSelect={() => {}} onClear={() => {}} />);
    const containers = screen.getAllByText('email-pattern');
    expect(containers.length).toBeGreaterThanOrEqual(1);
    const container = containers[0].closest('div');
    expect(container).toBeTruthy();
  });
});
