'use client';

import React from 'react';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';

export interface DatePickerProps {
  id?: string;
  name?: string;
  value?: string; // YYYY-MM-DD
  onChange?: (date: string) => void;
  label?: string;
  helperText?: string;
  error?: string;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  required?: boolean;
  showPresets?: boolean;
  className?: string;
  placeholder?: string;
}

export function DatePicker({
  id,
  name,
  value = '',
  onChange,
  label,
  helperText,
  error,
  minDate,
  maxDate,
  disabled = false,
  required = false,
  showPresets = true,
  className,
  placeholder,
}: DatePickerProps) {
  const { dict, locale } = useI18n();
  const generatedId = React.useId();
  const inputId = id || `date-picker-${generatedId}`;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;

  const isBn = locale === 'bn';

  const handleClear = () => {
    if (!disabled && onChange) {
      onChange('');
    }
  };

  const setPreset = (daysOffset: number) => {
    if (disabled || !onChange) return;
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    const yyyy = target.getFullYear();
    const mm = String(target.getMonth() + 1).padStart(2, '0');
    const dd = String(target.getDate()).padStart(2, '0');
    onChange(`${yyyy}-${mm}-${dd}`);
  };

  return (
    <div className={cn('flex flex-col space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-semibold tracking-wider text-slate-700 uppercase dark:text-slate-300"
        >
          {label}
          {required && <span className="ml-1 text-rose-500">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        <div className="pointer-events-none absolute left-3 flex items-center text-slate-400">
          <CalendarIcon className="h-4 w-4" aria-hidden="true" />
        </div>

        <input
          id={inputId}
          name={name}
          type="date"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          min={minDate}
          max={maxDate}
          disabled={disabled}
          required={required}
          placeholder={placeholder || (isBn ? 'তারিখ নির্বাচন করুন' : 'YYYY-MM-DD')}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          aria-invalid={Boolean(error)}
          className={cn(
            'flex min-h-[44px] w-full rounded-lg border bg-white px-3 py-2 pr-9 pl-9 text-sm text-slate-900 transition-colors',
            'focus:border-transparent focus:ring-2 focus:ring-emerald-500 focus:outline-none',
            'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400',
            'dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800/50',
            error
              ? 'border-rose-500 focus:ring-rose-500 dark:border-rose-500'
              : 'border-slate-300 dark:border-slate-700',
          )}
        />

        {value && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={dict.common.clear}
            className="absolute right-2.5 inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md text-slate-400 hover:text-slate-600 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {showPresets && !disabled && (
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setPreset(0)}
            className="inline-flex min-h-[32px] items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {dict.common.today}
          </button>
          <button
            type="button"
            onClick={() => setPreset(-1)}
            className="inline-flex min-h-[32px] items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {dict.common.yesterday}
          </button>
        </div>
      )}

      {error ? (
        <p id={errorId} className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
