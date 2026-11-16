import React from 'react';
import { cn, toBengaliNumeral } from '@/lib/utils';
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';

export function Pagination({
  className,
  'aria-label': ariaLabel = 'Pagination',
  ...props
}: React.ComponentProps<'nav'>) {
  return (
    <nav
      role="navigation"
      aria-label={ariaLabel}
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  );
}

export function PaginationContent({ className, ...props }: React.ComponentProps<'ul'>) {
  return <ul className={cn('flex flex-row items-center gap-1 sm:gap-2', className)} {...props} />;
}

export function PaginationItem({ className, ...props }: React.ComponentProps<'li'>) {
  return <li className={cn('', className)} {...props} />;
}

export interface PaginationLinkProps extends React.ComponentProps<'button'> {
  isActive?: boolean;
}

export function PaginationLink({
  className,
  isActive = false,
  children,
  ...props
}: PaginationLinkProps) {
  return (
    <button
      type="button"
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors select-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
        isActive
          ? 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface PaginationNavButtonProps extends React.ComponentProps<'button'> {
  locale?: 'bn' | 'en';
}

export function PaginationPrevious({
  className,
  locale = 'bn',
  disabled,
  ...props
}: PaginationNavButtonProps) {
  const label = locale === 'bn' ? 'পূর্ববর্তী' : 'Previous';
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      className={cn(
        'inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors select-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800',
        className,
      )}
      {...props}
    >
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export function PaginationNext({
  className,
  locale = 'bn',
  disabled,
  ...props
}: PaginationNavButtonProps) {
  const label = locale === 'bn' ? 'পরবর্তী' : 'Next';
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      className={cn(
        'inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors select-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800',
        className,
      )}
      {...props}
    >
      <span className="hidden sm:inline">{label}</span>
      <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

export function PaginationEllipsis({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex h-11 w-11 items-center justify-center text-slate-400', className)}
      {...props}
    >
      <MoreHorizontal className="h-4 w-4" />
      <span className="sr-only">আরও পৃষ্ঠা (More pages)</span>
    </span>
  );
}

export { toBengaliNumeral };
