import React from 'react';
import { cn } from '@/lib/utils';
import { ChevronDown, AlertCircle } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string;
  error?: string;
  helperText?: string;
  options: SelectOption[];
  placeholder?: string;
  sizeVariant?: 'sm' | 'md' | 'lg';
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      label,
      error,
      helperText,
      options,
      placeholder,
      sizeVariant = 'md',
      id,
      disabled,
      required,
      value,
      defaultValue,
      children,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;
    const errorId = `${selectId}-error`;
    const helperId = `${selectId}-helper`;

    const describedBy =
      [error ? errorId : undefined, helperText && !error ? helperId : undefined]
        .filter(Boolean)
        .join(' ') || undefined;

    const sizeStyles = {
      sm: 'h-9 min-h-[36px] text-xs pl-2.5 pr-8',
      md: 'h-11 min-h-[44px] text-sm pl-3 pr-10',
      lg: 'h-12 min-h-[48px] text-base pl-4 pr-11',
    };

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {label}
            {required && (
              <span className="ml-1 text-rose-500" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}
        <div className="relative flex items-center">
          <select
            id={selectId}
            ref={ref}
            disabled={disabled}
            required={required}
            value={value}
            defaultValue={defaultValue}
            aria-invalid={!!error}
            aria-describedby={describedBy}
            className={cn(
              'w-full appearance-none rounded-lg border border-slate-300 bg-white font-normal text-slate-900 transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800',
              sizeStyles[sizeVariant],
              error &&
                'border-rose-500 text-rose-900 focus:border-rose-600 focus:ring-rose-500/20 dark:border-rose-500 dark:text-rose-100',
              className,
            )}
            {...props}
          >
            {placeholder && (
              <option
                value=""
                disabled
                className="bg-white text-slate-400 dark:bg-slate-900 dark:text-slate-500"
              >
                {placeholder}
              </option>
            )}
            {options.map((opt) => (
              <option
                key={opt.value}
                value={opt.value}
                disabled={opt.disabled}
                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
              >
                {opt.label}
              </option>
            ))}
            {children}
          </select>
          <div className="pointer-events-none absolute right-3 flex items-center gap-1 text-slate-400 dark:text-slate-500">
            {error ? (
              <AlertCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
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
      </div>
    );
  },
);

Select.displayName = 'Select';
