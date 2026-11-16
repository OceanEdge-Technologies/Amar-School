import React from 'react';
import { AlertCircle, RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface InlineErrorProps {
  message: string;
  details?: string;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

export function InlineError({
  message,
  details,
  onRetry,
  retryLabel = 'Try Again',
  onDismiss,
  dismissLabel = 'Dismiss',
  className,
}: InlineErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <AlertCircle
          className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="truncate font-medium">{message}</p>
          {details && <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400">{details}</p>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 focus:ring-2 focus:ring-rose-500 focus:outline-none dark:text-rose-300 dark:hover:bg-rose-900/50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{retryLabel}</span>
          </button>
        )}

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={dismissLabel}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-rose-600 hover:bg-rose-100 focus:ring-2 focus:ring-rose-500 focus:outline-none dark:text-rose-400 dark:hover:bg-rose-900/50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
