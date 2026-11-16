'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { GraduationCap, Languages, Shield } from 'lucide-react';

export function Navbar() {
  const pathname = usePathname();
  const { locale, setLocale, dict } = useI18n();

  // In App Router, AppShell and AuthLayout manage their own headers on application routes
  if (pathname !== '/' && !pathname.startsWith('/showcase')) {
    return null;
  }

  const toggleLocale = () => {
    setLocale(locale === 'bn' ? 'en' : 'bn');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60 dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-90">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <span className="block text-lg leading-none font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {dict.common.appName}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Amar School Platform
              </span>
            </div>
          </Link>
          <Badge variant="success" className="ml-2 hidden sm:inline-flex">
            Release One
          </Badge>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 md:flex dark:border-slate-700 dark:bg-slate-800">
            <Shield className="h-3.5 w-3.5 text-emerald-600" />
            <span>Tenant Isolated & RBAC Protected</span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={toggleLocale}
            className="flex items-center gap-1.5"
            aria-label={`Switch to ${locale === 'bn' ? 'English' : 'Bangla'}`}
          >
            <Languages className="h-4 w-4 text-slate-500" />
            <span className="font-semibold">{locale === 'bn' ? 'English' : 'বাংলা'}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
