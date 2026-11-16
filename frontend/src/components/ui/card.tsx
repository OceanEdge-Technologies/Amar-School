import React from 'react';
import { cn } from '@/lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'outlined';
}

export function Card({ className, variant = 'default', ...props }: CardProps) {
  const variantStyles = {
    default: 'border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900',
    elevated: 'border border-slate-200 bg-white shadow-md dark:border-slate-800 dark:bg-slate-900',
    outlined:
      'border-2 border-slate-300 bg-white shadow-none dark:border-slate-700 dark:bg-slate-900',
  };

  return (
    <div
      className={cn(
        'rounded-xl text-slate-900 transition-all dark:text-slate-100',
        variantStyles[variant],
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />;
}

export interface CardTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  headingLevel?: 'h2' | 'h3' | 'h4' | 'h5';
}

export function CardTitle({ className, headingLevel = 'h3', children, ...props }: CardTitleProps) {
  return React.createElement(
    headingLevel,
    {
      className: cn(
        'text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100',
        className,
      ),
      ...props,
    },
    children,
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm text-slate-500 dark:text-slate-400', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6 pt-0', className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-center p-6 pt-0', className)} {...props} />;
}
