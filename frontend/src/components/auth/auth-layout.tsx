'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Globe } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

export interface AuthLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  showLanguageToggle?: boolean;
  className?: string;
}

export function AuthLayout({
  children,
  title,
  subtitle,
  showLanguageToggle = true,
  className,
}: AuthLayoutProps) {
  const { dict, locale, setLocale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <div className="flex min-h-screen w-full flex-col justify-between bg-slate-50 dark:bg-slate-950">
      {/* Top Header / Language Switcher */}
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg p-1 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          aria-label={dict.common.appName}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/ecd066d5-d2f2-46aa-bbaa-9f27a1eadb6b.jpeg"
            alt=""
            className="h-9 w-auto max-w-[116px] shrink-0 rounded-lg border border-slate-200 bg-white object-contain px-1.5 py-0.5 shadow-sm dark:border-slate-700"
          />
          <div>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {dict.common.appName}
            </span>
            <span className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
              {dict.institutions.SCHOOL} ও {dict.institutions.COACHING_CENTER}
            </span>
          </div>
        </Link>

        {showLanguageToggle && (
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <Globe className="ml-1.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setLocale('bn')}
              aria-label="বাংলা ভাষা নির্বাচন করুন"
              aria-pressed={isBn}
              className={cn(
                'min-h-[32px] rounded-md px-2.5 text-xs font-semibold transition-colors',
                isBn
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-label="Select English Language"
              aria-pressed={!isBn}
              className={cn(
                'min-h-[32px] rounded-md px-2.5 text-xs font-semibold transition-colors',
                !isBn
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              English
            </button>
          </div>
        )}
      </header>

      {/* Main Auth Content Surface */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className={cn('w-full max-w-md space-y-6', className)}>
          {(title || subtitle) && (
            <div className="space-y-2 text-center">
              {title && (
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mx-auto max-w-sm text-sm text-slate-600 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
            {children}
          </div>

          {/* Security & Trust Footer */}
          <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{dict.auth.secNote}</span>
          </div>
        </div>
      </main>

      {/* Page Footer */}
      <footer className="w-full py-4 text-center text-xs text-slate-400 dark:text-slate-600">
        &copy; {new Date().getFullYear()} {dict.common.appName}. All rights reserved.
      </footer>
    </div>
  );
}
