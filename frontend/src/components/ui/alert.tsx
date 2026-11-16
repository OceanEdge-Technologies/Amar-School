import React from 'react';
import { cn } from '@/lib/utils';
import { Info, CheckCircle2, AlertTriangle, AlertCircle, X } from 'lucide-react';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'info' | 'success' | 'warning' | 'destructive';
  title?: string;
  onDismiss?: () => void;
  dismissLabel?: string;
  headingLevel?: 'h3' | 'h4' | 'h5';
}

export function Alert({
  className,
  variant = 'info',
  title,
  children,
  onDismiss,
  dismissLabel = 'Dismiss',
  headingLevel = 'h4',
  ...props
}: AlertProps) {
  const isDestructiveOrWarning = variant === 'destructive' || variant === 'warning';
  const role = isDestructiveOrWarning ? 'alert' : 'status';

  const icons = {
    info: <Info className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
    success: (
      <CheckCircle2
        className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
    ),
    warning: (
      <AlertTriangle
        className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
        aria-hidden="true"
      />
    ),
    destructive: (
      <AlertCircle
        className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400"
        aria-hidden="true"
      />
    ),
  };

  const variants = {
    info: 'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/40 dark:border-sky-800 dark:text-sky-200',
    success:
      'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200',
    warning:
      'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200',
    destructive:
      'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200',
  };

  return (
    <div
      role={role}
      className={cn(
        'relative flex w-full items-start gap-3 rounded-lg border p-4 text-sm transition-all',
        variants[variant],
        className,
      )}
      {...props}
    >
      <div className="pt-0.5">{icons[variant]}</div>
      <div className="flex-1 space-y-1">
        {title &&
          React.createElement(headingLevel, { className: 'font-semibold leading-tight' }, title)}
        <div className="text-sm leading-relaxed opacity-90">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="ml-auto inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md p-1 opacity-70 hover:opacity-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
