import React from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  error?: string;
  helperText?: string;
  isSuccess?: boolean;
  successMessage?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  sizeVariant?: 'sm' | 'md' | 'lg';
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type = 'text',
      label,
      error,
      helperText,
      isSuccess = false,
      successMessage,
      leftIcon,
      rightIcon,
      sizeVariant = 'md',
      id,
      disabled,
      required,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;
    const successId = `${inputId}-success`;

    const describedBy =
      [
        error ? errorId : undefined,
        helperText && !error ? helperId : undefined,
        isSuccess && successMessage ? successId : undefined,
      ]
        .filter(Boolean)
        .join(' ') || undefined;

    const sizeStyles = {
      sm: 'h-9 min-h-[36px] text-xs px-2.5',
      md: 'h-11 min-h-[44px] text-sm px-3',
      lg: 'h-12 min-h-[48px] text-base px-4',
    };

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label
            htmlFor={inputId}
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
          {leftIcon && (
            <div className="pointer-events-none absolute left-3 flex items-center text-slate-400 dark:text-slate-500">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            type={type}
            ref={ref}
            disabled={disabled}
            required={required}
            aria-invalid={!!error}
            aria-describedby={describedBy}
            className={cn(
              'w-full rounded-lg border border-slate-300 bg-white font-normal text-slate-900 transition-colors placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800',
              sizeStyles[sizeVariant],
              leftIcon && 'pl-9',
              (rightIcon || error || isSuccess) && 'pr-9',
              error &&
                'border-rose-500 text-rose-900 focus:border-rose-600 focus:ring-rose-500/20 dark:border-rose-500 dark:text-rose-100',
              isSuccess &&
                !error &&
                'border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/20',
              className,
            )}
            {...props}
          />
          <div className="pointer-events-none absolute right-3 flex items-center">
            {error ? (
              <AlertCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
            ) : isSuccess ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            ) : (
              rightIcon && <span className="text-slate-400 dark:text-slate-500">{rightIcon}</span>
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
        {isSuccess && successMessage && !error && (
          <p id={successId} className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {successMessage}
          </p>
        )}
        {helperText && !error && !(isSuccess && successMessage) && (
          <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400">
            {helperText}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';
