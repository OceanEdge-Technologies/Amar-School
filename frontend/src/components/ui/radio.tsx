'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface RadioOption {
  value: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps {
  name: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  options: RadioOption[];
  label?: string;
  error?: string;
  helperText?: string;
  className?: string;
  orientation?: 'vertical' | 'horizontal';
  disabled?: boolean;
}

export function RadioGroup({
  name,
  value,
  defaultValue,
  onChange,
  options,
  label,
  error,
  helperText,
  className,
  orientation = 'vertical',
  disabled = false,
}: RadioGroupProps) {
  const generatedId = React.useId();
  const [internalValue, setInternalValue] = React.useState<string | undefined>(
    value ?? defaultValue,
  );

  const currentValue = value !== undefined ? value : internalValue;

  const handleChange = (val: string) => {
    if (value === undefined) {
      setInternalValue(val);
    }
    onChange?.(val);
  };

  const groupLabelId = `${generatedId}-label`;
  const errorId = `${generatedId}-error`;
  const helperId = `${generatedId}-helper`;

  return (
    <fieldset
      role="radiogroup"
      aria-labelledby={label ? groupLabelId : undefined}
      aria-describedby={
        [error ? errorId : undefined, helperText && !error ? helperId : undefined]
          .filter(Boolean)
          .join(' ') || undefined
      }
      className={cn('space-y-2 text-left', className)}
    >
      {label && (
        <legend
          id={groupLabelId}
          className="text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          {label}
        </legend>
      )}
      <div
        className={cn(
          'flex gap-3',
          orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap gap-4',
        )}
      >
        {options.map((opt) => {
          const optionId = `${generatedId}-${opt.value}`;
          const isChecked = currentValue === opt.value;
          const isOptDisabled = disabled || opt.disabled;

          return (
            <label
              key={opt.value}
              htmlFor={optionId}
              className={cn(
                'group relative flex min-h-[44px] cursor-pointer items-start gap-3 py-1.5 select-none',
                isOptDisabled && 'cursor-not-allowed opacity-60',
              )}
            >
              <div className="relative flex h-5 items-center pt-0.5">
                <input
                  id={optionId}
                  type="radio"
                  name={name}
                  value={opt.value}
                  checked={isChecked}
                  disabled={isOptDisabled}
                  onChange={() => handleChange(opt.value)}
                  className="peer sr-only"
                />
                <div
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 bg-white transition-all peer-checked:border-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:peer-checked:border-emerald-500',
                    error && 'border-rose-500 peer-focus-visible:ring-rose-500',
                    isOptDisabled && 'bg-slate-100 dark:bg-slate-800',
                  )}
                >
                  {isChecked && (
                    <div className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-500" />
                  )}
                </div>
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {opt.label}
                </span>
                {opt.description && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {opt.description}
                  </span>
                )}
              </div>
            </label>
          );
        })}
      </div>
      {error && (
        <p
          id={errorId}
          className="text-xs font-medium text-rose-600 dark:text-rose-400"
          role="alert"
        >
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      )}
    </fieldset>
  );
}
