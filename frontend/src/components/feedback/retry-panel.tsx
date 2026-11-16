import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface RetryPanelProps {
  title?: string;
  description?: string;
  errorCode?: string;
  onRetry: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  className?: string;
}

export function RetryPanel({
  title = 'Data Loading Failed',
  description = 'Unable to fetch the latest records. This may be due to a temporary network issue or server delay.',
  errorCode,
  onRetry,
  retryLabel = 'Try Again',
  isRetrying = false,
  className,
}: RetryPanelProps) {
  return (
    <Card
      role="alert"
      className={cn(
        'border-rose-200 bg-rose-50/40 text-center dark:border-rose-900/40 dark:bg-rose-950/20',
        className,
      )}
    >
      <CardContent className="flex flex-col items-center justify-center p-8 sm:p-10">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>

        <h3 className="text-base font-semibold text-rose-950 dark:text-rose-100">{title}</h3>

        <p className="mt-1.5 max-w-md text-sm text-rose-800 dark:text-rose-300">{description}</p>

        {errorCode && (
          <span className="mt-2 inline-flex items-center rounded-md bg-rose-100 px-2 py-0.5 font-mono text-xs font-medium text-rose-800 dark:bg-rose-900/60 dark:text-rose-200">
            Error Code: {errorCode}
          </span>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="outline"
            size="md"
            onClick={onRetry}
            disabled={isRetrying}
            className="border-rose-300 bg-white text-rose-800 hover:bg-rose-50 hover:text-rose-900 focus-visible:ring-rose-500 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200 dark:hover:bg-rose-950/50"
          >
            <RefreshCw
              className={cn('mr-2 h-4 w-4', isRetrying && 'animate-spin')}
              aria-hidden="true"
            />
            {isRetrying ? 'Retrying...' : retryLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
