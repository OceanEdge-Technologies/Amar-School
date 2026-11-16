import React from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle2, Clock, XCircle, AlertTriangle, Info } from 'lucide-react';

export type StatusType =
  'active' | 'pending' | 'inactive' | 'success' | 'warning' | 'danger' | 'info';

export interface StatusIndicatorProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: StatusType;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  pulse?: boolean;
}

export function StatusIndicator({
  className,
  status,
  label,
  size = 'md',
  showIcon = true,
  pulse = false,
  ...props
}: StatusIndicatorProps) {
  const statusConfig = {
    active: {
      color: 'bg-emerald-500',
      text: 'text-emerald-800 dark:text-emerald-300',
      icon: (
        <CheckCircle2
          className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      ),
      defaultLabel: 'সক্রিয় (Active)',
    },
    success: {
      color: 'bg-emerald-500',
      text: 'text-emerald-800 dark:text-emerald-300',
      icon: (
        <CheckCircle2
          className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      ),
      defaultLabel: 'সফল (Success)',
    },
    pending: {
      color: 'bg-amber-500',
      text: 'text-amber-800 dark:text-amber-300',
      icon: <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
      defaultLabel: 'বিচারাধীন (Pending)',
    },
    warning: {
      color: 'bg-amber-500',
      text: 'text-amber-800 dark:text-amber-300',
      icon: (
        <AlertTriangle
          className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
      ),
      defaultLabel: 'সতর্কতা (Warning)',
    },
    inactive: {
      color: 'bg-slate-400',
      text: 'text-slate-700 dark:text-slate-300',
      icon: (
        <XCircle className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
      ),
      defaultLabel: 'নিষ্ক্রিয় (Inactive)',
    },
    danger: {
      color: 'bg-rose-500',
      text: 'text-rose-800 dark:text-rose-300',
      icon: <XCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />,
      defaultLabel: 'অনুপস্থিত / বাতিল (Danger)',
    },
    info: {
      color: 'bg-sky-500',
      text: 'text-sky-800 dark:text-sky-300',
      icon: <Info className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
      defaultLabel: 'তথ্য (Info)',
    },
  };

  const config = statusConfig[status];
  const displayLabel = label ?? config.defaultLabel;

  const sizeStyles = {
    sm: 'text-xs gap-1',
    md: 'text-sm gap-1.5',
    lg: 'text-base gap-2',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center font-medium select-none',
        config.text,
        sizeStyles[size],
        className,
      )}
      {...props}
    >
      {showIcon ? (
        config.icon
      ) : (
        <span className="relative flex h-2 w-2">
          {pulse && (
            <span
              className={cn(
                'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 motion-reduce:animate-none',
                config.color,
              )}
            />
          )}
          <span className={cn('relative inline-flex h-2 w-2 rounded-full', config.color)} />
        </span>
      )}
      <span>{displayLabel}</span>
    </span>
  );
}
