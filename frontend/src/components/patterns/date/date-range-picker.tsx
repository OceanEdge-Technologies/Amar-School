'use client';

import React from 'react';
import { Calendar as CalendarIcon, ArrowRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';

export interface DateRangeValue {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface DateRangePickerProps {
  value?: DateRangeValue;
  onChange?: (range: DateRangeValue) => void;
  label?: string;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  className?: string;
}

export function DateRangePicker({
  value = { startDate: '', endDate: '' },
  onChange,
  label,
  helperText,
  error,
  disabled = false,
  className,
}: DateRangePickerProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const handleStartChange = (startDate: string) => {
    if (!onChange) return;
    let endDate = value.endDate;
    if (endDate && startDate > endDate) {
      endDate = startDate;
    }
    onChange({ startDate, endDate });
  };

  const handleEndChange = (endDate: string) => {
    if (!onChange) return;
    let startDate = value.startDate;
    if (startDate && endDate < startDate) {
      startDate = endDate;
    }
    onChange({ startDate, endDate });
  };

  const handleClear = () => {
    if (!disabled && onChange) {
      onChange({ startDate: '', endDate: '' });
    }
  };

  const setRangePreset = (daysBack: number) => {
    if (disabled || !onChange) return;
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - daysBack);

    const formatDate = (d: Date) => {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    onChange({
      startDate: formatDate(start),
      endDate: formatDate(end),
    });
  };

  return (
    <div className={cn('flex flex-col space-y-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold tracking-wider text-slate-700 uppercase dark:text-slate-300">
            {label}
          </label>
          {(value.startDate || value.endDate) && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>{dict.common.clear}</span>
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col items-center gap-2 sm:flex-row">
        {/* Start Date */}
        <div className="relative w-full">
          <div className="pointer-events-none absolute top-1/2 left-3 flex -translate-y-1/2 items-center text-slate-400">
            <CalendarIcon className="h-4 w-4" aria-hidden="true" />
          </div>
          <input
            type="date"
            aria-label={dict.common.startDate}
            value={value.startDate}
            onChange={(e) => handleStartChange(e.target.value)}
            disabled={disabled}
            className={cn(
              'flex min-h-[44px] w-full rounded-lg border bg-white px-3 py-2 pl-9 text-sm text-slate-900 transition-colors',
              'focus:border-transparent focus:ring-2 focus:ring-emerald-500 focus:outline-none',
              'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400',
              'dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800/50',
              'border-slate-300 dark:border-slate-700',
            )}
          />
        </div>

        <ArrowRight
          className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block"
          aria-hidden="true"
        />

        {/* End Date */}
        <div className="relative w-full">
          <div className="pointer-events-none absolute top-1/2 left-3 flex -translate-y-1/2 items-center text-slate-400">
            <CalendarIcon className="h-4 w-4" aria-hidden="true" />
          </div>
          <input
            type="date"
            aria-label={dict.common.endDate}
            value={value.endDate}
            min={value.startDate}
            onChange={(e) => handleEndChange(e.target.value)}
            disabled={disabled}
            className={cn(
              'flex min-h-[44px] w-full rounded-lg border bg-white px-3 py-2 pl-9 text-sm text-slate-900 transition-colors',
              'focus:border-transparent focus:ring-2 focus:ring-emerald-500 focus:outline-none',
              'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400',
              'dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800/50',
              'border-slate-300 dark:border-slate-700',
            )}
          />
        </div>
      </div>

      {/* Quick Range Presets */}
      {!disabled && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setRangePreset(7)}
            className="inline-flex min-h-[32px] items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {isBn ? 'গত ৭ দিন' : 'Last 7 Days'}
          </button>
          <button
            type="button"
            onClick={() => setRangePreset(30)}
            className="inline-flex min-h-[32px] items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {isBn ? 'গত ৩০ দিন' : 'Last 30 Days'}
          </button>
        </div>
      )}

      {error ? (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">{helperText}</p>
      ) : null}
    </div>
  );
}
