import React from 'react';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface SuccessFeedbackProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export function SuccessFeedback({
  title = 'Action Completed Successfully',
  description = 'Your operation has been processed and saved.',
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: SuccessFeedbackProps) {
  return (
    <Card
      role="status"
      className={cn(
        'border-emerald-200 bg-emerald-50/50 text-center dark:border-emerald-900/50 dark:bg-emerald-950/20',
        className,
      )}
    >
      <CardContent className="flex flex-col items-center justify-center p-8 sm:p-10">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-900/60 dark:text-emerald-400">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>

        <h3 className="text-base font-semibold text-emerald-950 dark:text-emerald-100">{title}</h3>

        <p className="mt-1.5 max-w-md text-sm text-emerald-800 dark:text-emerald-300">
          {description}
        </p>

        {(actionLabel || secondaryActionLabel) && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {secondaryActionLabel && onSecondaryAction && (
              <Button
                variant="outline"
                size="md"
                onClick={onSecondaryAction}
                className="border-emerald-300 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:text-emerald-200"
              >
                {secondaryActionLabel}
              </Button>
            )}

            {actionLabel && onAction && (
              <Button
                variant="primary"
                size="md"
                onClick={onAction}
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <span>{actionLabel}</span>
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
