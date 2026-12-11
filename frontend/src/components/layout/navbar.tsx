'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import { Languages, ArrowRight, LayoutDashboard } from 'lucide-react';

export function Navbar() {
  const pathname = usePathname();
  const { locale, setLocale, dict } = useI18n();
  const session = useOptionalSession();
  const isBn = locale === 'bn';

  // In App Router, AppShell and AuthLayout manage their own headers on application routes
  if (pathname !== '/' && !pathname.startsWith('/showcase')) {
    return null;
  }

  const isAuthenticated = Boolean(
    session?.isAuthenticated && session.sessionStatus === 'AUTHENTICATED',
  );

  const toggleLocale = () => {
    setLocale(locale === 'bn' ? 'en' : 'bn');
  };

  const navLinks = [
    { href: '/#features', label: isBn ? 'সুবিধাসমূহ' : 'Features' },
    { href: '/#institutions', label: isBn ? 'স্কুল ও কোচিং' : 'Institutions' },
    { href: '/#plans', label: isBn ? 'প্যাকেজ' : 'Plans' },
    { href: '/#payments', label: isBn ? 'পেমেন্ট' : 'Payments' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-md supports-[backdrop-filter]:bg-white/75 dark:border-slate-800/80 dark:bg-slate-950/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/ecd066d5-d2f2-46aa-bbaa-9f27a1eadb6b.jpeg"
              alt=""
              className="h-9 w-auto max-w-[116px] shrink-0 rounded-lg border border-slate-200 bg-white object-contain px-1.5 py-0.5 shadow-xs dark:border-slate-700"
            />
            <div className="min-w-0">
              <span className="block truncate text-base leading-tight font-bold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
                {dict.common.appName}
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block dark:text-slate-400">
                {isBn ? 'স্কুল ও কোচিং ম্যানেজমেন্ট' : 'School & Coaching Platform'}
              </span>
            </div>
          </Link>

          <nav
            aria-label={isBn ? 'মূল নেভিগেশন' : 'Primary Navigation'}
            className="hidden items-center gap-6 lg:flex"
          >
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-slate-600 transition-colors hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-400"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleLocale}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none sm:px-3 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label={`Switch to ${isBn ? 'English' : 'Bangla'}`}
          >
            <Languages
              className="h-4 w-4 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{isBn ? 'English' : 'বাংলা'}</span>
          </button>

          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:outline-none sm:px-4 sm:text-sm"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>{isBn ? 'ড্যাশবোর্ডে যান' : 'Go to Dashboard'}</span>
              <ArrowRight className="hidden h-4 w-4 sm:inline-block" aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden min-h-[40px] items-center rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none sm:inline-flex dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {isBn ? 'লগইন' : 'Sign In'}
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:outline-none sm:px-4 sm:text-sm"
              >
                <span>{isBn ? 'শুরু করুন' : 'Get Started'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
