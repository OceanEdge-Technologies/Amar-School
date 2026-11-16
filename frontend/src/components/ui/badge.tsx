import React from 'react';
import { cn } from '@/lib/utils';
import { ROLE_THEME_TOKENS } from '@/lib/tokens';

export type RoleThemeKey = keyof typeof ROLE_THEME_TOKENS;

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | 'default'
    | 'primary'
    | 'secondary'
    | 'success'
    | 'warning'
    | 'destructive'
    | 'outline'
    | 'info';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
  roleTheme?: RoleThemeKey;
}

export function Badge({
  className,
  variant = 'default',
  size = 'md',
  dot = false,
  roleTheme,
  children,
  ...props
}: BadgeProps) {
  const variants = {
    default:
      'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    primary:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    secondary:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    success:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    warning:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    destructive:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    info: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
    outline:
      'border-slate-300 text-slate-700 bg-transparent dark:border-slate-700 dark:text-slate-300',
  };

  const sizes = {
    sm: 'px-2 py-0.5 text-[11px] gap-1',
    md: 'px-2.5 py-0.5 text-xs gap-1.5',
    lg: 'px-3 py-1 text-sm gap-2',
  };

  const roleStyles: Record<RoleThemeKey, string> = {
    HEAD_TEACHER:
      'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    COACHING_DIRECTOR:
      'bg-teal-50 text-teal-800 border-teal-300 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800',
    ASSISTANT_HEAD_TEACHER:
      'bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
    TEACHER:
      'bg-teal-50 text-teal-800 border-teal-300 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800',
    AUTHORIZED_STAFF:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    STUDENT:
      'bg-purple-50 text-purple-900 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border font-medium transition-colors select-none',
        roleTheme ? roleStyles[roleTheme] : variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            variant === 'success' || roleTheme === 'HEAD_TEACHER'
              ? 'bg-emerald-600'
              : variant === 'warning' || roleTheme === 'AUTHORIZED_STAFF'
                ? 'bg-amber-600'
                : variant === 'destructive'
                  ? 'bg-rose-600'
                  : variant === 'info'
                    ? 'bg-sky-600'
                    : 'bg-slate-500',
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </div>
  );
}
