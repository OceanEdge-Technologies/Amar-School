import React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActiveFilter } from '@/types/data-grid';

export interface FilterChipProps {
  label: string;
  value: string;
  displayValue?: string;
  onRemove: () => void;
  className?: string;
}

export function FilterChip({ label, value, displayValue, onRemove, className }: FilterChipProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
        className,
      )}
    >
      <span className="text-slate-500 dark:text-slate-400">{label}:</span>
      <span className="font-semibold text-slate-900 dark:text-slate-100">
        {displayValue || value}
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter for ${label}: ${displayValue || value}`}
        className="ml-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:hover:bg-slate-700 dark:hover:text-slate-200"
      >
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </span>
  );
}

export interface FilterBarProps {
  filters: ActiveFilter[];
  onRemoveFilter: (field: string) => void;
  onClearAll: () => void;
  clearLabel?: string;
  className?: string;
}

export function FilterBar({
  filters,
  onRemoveFilter,
  onClearAll,
  clearLabel = 'Clear all',
  className,
}: FilterBarProps) {
  if (filters.length === 0) return null;

  return (
    <div
      className={cn('flex flex-wrap items-center gap-2 py-2 text-xs', className)}
      aria-label="Active Filters"
    >
      <span className="font-medium text-slate-500 dark:text-slate-400">Active Filters:</span>

      {filters.map((filter) => (
        <FilterChip
          key={`${filter.field}-${filter.value}`}
          label={filter.label}
          value={filter.value}
          displayValue={filter.displayValue}
          onRemove={() => onRemoveFilter(filter.field)}
        />
      ))}

      <button
        type="button"
        onClick={onClearAll}
        className="inline-flex min-h-[32px] items-center rounded-md px-2 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 focus:ring-2 focus:ring-rose-500 focus:outline-none dark:text-rose-400 dark:hover:bg-rose-950/40"
      >
        {clearLabel}
      </button>
    </div>
  );
}
