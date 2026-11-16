'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Check, Minus } from 'lucide-react';

export interface CheckboxProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'size'
> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  error?: string;
  indeterminate?: boolean;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      className,
      label,
      description,
      error,
      indeterminate = false,
      id,
      disabled,
      checked,
      onChange,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const checkboxId = id || generatedId;
    const errorId = `${checkboxId}-error`;
    const descId = `${checkboxId}-desc`;
    const innerRef = React.useRef<HTMLInputElement | null>(null);

    React.useEffect(() => {
      if (innerRef.current) {
        innerRef.current.indeterminate = indeterminate;
      }
    }, [indeterminate]);

    const handleRef = (node: HTMLInputElement | null) => {
      innerRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    };

    return (
      <div className={cn('flex flex-col space-y-1', className)}>
        <label
          htmlFor={checkboxId}
          className={cn(
            'group relative flex min-h-[44px] cursor-pointer items-start gap-3 py-1.5 select-none',
            disabled && 'cursor-not-allowed opacity-60',
          )}
        >
          <div className="relative flex h-5 items-center pt-0.5">
            <input
              id={checkboxId}
              type="checkbox"
              ref={handleRef}
              disabled={disabled}
              checked={checked}
              onChange={onChange}
              aria-invalid={!!error}
              aria-describedby={
                [error ? errorId : undefined, description ? descId : undefined]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              className="peer sr-only"
              {...props}
            />
            <div
              className={cn(
                'flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white transition-all peer-checked:border-emerald-600 peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:peer-checked:border-emerald-500 dark:peer-checked:bg-emerald-600',
                indeterminate && 'border-emerald-600 bg-emerald-600 dark:border-emerald-500',
                error && 'border-rose-500 peer-focus-visible:ring-rose-500',
                disabled && 'bg-slate-100 peer-checked:bg-slate-400 dark:bg-slate-800',
              )}
            >
              {indeterminate ? (
                <Minus className="h-3.5 w-3.5 text-white" aria-hidden="true" strokeWidth={3} />
              ) : checked ? (
                <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" strokeWidth={3} />
              ) : null}
            </div>
          </div>
          {(label || description) && (
            <div className="flex flex-col">
              {label && (
                <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {label}
                </span>
              )}
              {description && (
                <span id={descId} className="text-xs text-slate-500 dark:text-slate-400">
                  {description}
                </span>
              )}
            </div>
          )}
        </label>
        {error && (
          <p
            id={errorId}
            className="pl-8 text-xs font-medium text-rose-600 dark:text-rose-400"
            role="alert"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);

Checkbox.displayName = 'Checkbox';
