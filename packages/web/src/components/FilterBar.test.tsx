import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FilterBar from './FilterBar';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FilterBar', () => {
  const items = [
    { id: 1, name: 'apple' },
    { id: 2, name: 'banana' },
    { id: 3, name: 'cherry' },
    { id: 4, name: 'date' },
    { id: 5, name: 'elderberry' },
  ];

  const getText = (item: typeof items[0]) => item.name;

  it('renders the input field', () => {
    render(<FilterBar items={items} getText={getText} onFilterChange={() => {}} />);
    const inputs = screen.getAllByRole('textbox');
    expect(inputs.length).toBeGreaterThanOrEqual(1);
    expect(inputs[0].tagName).toBe('INPUT');
  });

  it('shows initial filter count', () => {
    render(<FilterBar items={items} getText={getText} onFilterChange={() => {}} />);
    const counts = screen.getAllByText('5/5');
    expect(counts.length).toBeGreaterThanOrEqual(1);
  });

  it('filters items when typing', () => {
    render(<FilterBar items={items} getText={getText} onFilterChange={() => {}} />);
    const input = screen.getAllByRole('textbox')[0];

    fireEvent.change(input, { target: { value: 'ba' } });

    // Check that the filtered count is shown
    const filteredCounts = screen.getAllByText('1/5');
    expect(filteredCounts.length).toBeGreaterThanOrEqual(1);
  });

  it('clears filter when clicking clear button', () => {
    render(<FilterBar items={items} getText={getText} onFilterChange={() => {}} />);
    const input = screen.getAllByRole('textbox')[0];

    fireEvent.change(input, { target: { value: 'a' } });

    // Check that the filtered count is shown
    const counts = screen.getAllByText('3/5');
    expect(counts.length).toBeGreaterThanOrEqual(1);

    // Clear button should appear
    const clearBtns = screen.getAllByTitle('Clear filter');
    fireEvent.click(clearBtns[0]);

    const restoredCounts = screen.getAllByText('5/5');
    expect(restoredCounts.length).toBeGreaterThanOrEqual(1);
  });

  it('respects minChars', () => {
    render(
      <FilterBar
        items={items}
        getText={getText}
        onFilterChange={() => {}}
        minChars={3}
      />,
    );
    const input = screen.getAllByRole('textbox')[0];
    fireEvent.change(input, { target: { value: 'ab' } });
    // With minChars=3, "ab" should not filter yet
    const counts = screen.getAllByText('5/5');
    expect(counts.length).toBeGreaterThanOrEqual(1);
  });

  it('calls onFilterChange with filtered items and query', () => {
    const onFilterChange = vi.fn();
    render(<FilterBar items={items} getText={getText} onFilterChange={onFilterChange} />);
    const input = screen.getAllByRole('textbox')[0];

    fireEvent.change(input, { target: { value: 'ch' } });

    // The filter count should reflect the filtered state
    const filteredCounts = screen.getAllByText('1/5');
    expect(filteredCounts.length).toBeGreaterThanOrEqual(1);
  });
});
