import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SearchableSelect } from '@/components/ui/searchable-select';

const OPTIONS = [
  { value: '1', label: 'UAT Model School (uat-model)' },
  { value: '2', label: 'আদর্শ উচ্চ বিদ্যালয় (adarsha)' },
  { value: '3', label: 'City Coaching Center (city)' },
];

function setup(overrides: Partial<React.ComponentProps<typeof SearchableSelect>> = {}) {
  const onChange = vi.fn();
  render(
    <SearchableSelect
      label="প্রতিষ্ঠান নির্বাচন"
      value="1"
      onChange={onChange}
      options={OPTIONS}
      placeholder="প্রতিষ্ঠান খুঁজে নির্বাচন করুন"
      searchPlaceholder="নাম বা কোড লিখে খুঁজুন…"
      emptyMessage="কোনো প্রতিষ্ঠান খুঁজে পাওয়া যায়নি।"
      required
      {...overrides}
    />,
  );
  return { onChange };
}

describe('SearchableSelect', () => {
  it('shows the selected option on the trigger', () => {
    setup();
    const trigger = screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i });
    expect(trigger).toHaveTextContent('UAT Model School (uat-model)');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a searchable listbox and filters by English name or code', () => {
    setup();
    fireEvent.click(screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i }));

    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'city' } });

    expect(screen.getByRole('option', { name: /City Coaching Center/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /UAT Model School/i })).not.toBeInTheDocument();
  });

  it('filters by Bangla name', () => {
    setup();
    fireEvent.click(screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i }));

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'আদর্শ' } });

    expect(screen.getByRole('option', { name: /আদর্শ উচ্চ বিদ্যালয়/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /UAT Model School/i })).not.toBeInTheDocument();
  });

  it('shows the empty message when nothing matches', () => {
    setup();
    fireEvent.click(screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i }));

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz' } });

    expect(screen.getByText('কোনো প্রতিষ্ঠান খুঁজে পাওয়া যায়নি।')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('selects an option and closes the panel', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i }));

    fireEvent.click(screen.getByRole('option', { name: /City Coaching Center/i }));

    expect(onChange).toHaveBeenCalledWith('3');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation and Enter to select', () => {
    const { onChange } = setup();
    const trigger = screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i });

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const search = screen.getByRole('searchbox');
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('2');
  });

  it('closes on Escape without changing the value', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i }));
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders an accessible error state', () => {
    setup({ error: 'প্রতিষ্ঠান নির্বাচন করুন' });
    expect(screen.getByRole('alert')).toHaveTextContent('প্রতিষ্ঠান নির্বাচন করুন');
    expect(screen.getByRole('combobox', { name: /প্রতিষ্ঠান নির্বাচন/i })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});
