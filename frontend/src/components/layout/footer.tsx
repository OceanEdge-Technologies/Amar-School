'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';

export function Footer() {
  const pathname = usePathname();
  const { dict } = useI18n();

  // In App Router, AppShell and AuthLayout provide full-screen layouts on application routes
  if (pathname !== '/' && !pathname.startsWith('/showcase')) {
    return null;
  }

  return (
    <footer className="border-t border-slate-200 bg-white py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
      <div className="mx-auto max-w-7xl space-y-2 px-4 sm:px-6 lg:px-8">
        <p className="font-medium text-slate-700 dark:text-slate-300">
          {dict.common.appName} — {dict.common.tagline}
        </p>
        <p className="text-xs">
          © {new Date().getFullYear()} Amar School. Designed for Bangladeshi Schools & Solo Coaching
          Centers.
        </p>
        <div className="flex items-center justify-center gap-4 pt-2 text-xs text-slate-400">
          <span>Server-Side Authorization Enforced</span>
          <span>•</span>
          <span>Zero-Cloud Local First</span>
          <span>•</span>
          <span>Next.js App Router Architecture</span>
        </div>
      </div>
    </footer>
  );
}
