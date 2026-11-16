'use client';

import React from 'react';
import { PageHeader, BreadcrumbCrumb } from './page-header';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { ShieldCheck, Sparkles, Filter, Plus, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface RouteShellProps {
  title: string;
  description: string;
  breadcrumbs: BreadcrumbCrumb[];
  capabilitiesNotice?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  headingLevel?: 'h1' | 'h2' | 'h3';
  className?: string;
}

export function RouteShell({
  title,
  description,
  breadcrumbs,
  capabilitiesNotice,
  actions,
  children,
  headingLevel = 'h1',
  className,
}: RouteShellProps) {
  const { dict, locale } = useI18n();
  const { currentRole, institutionType, institutionName } = useSession();
  const isBn = locale === 'bn';

  const roleLabel = dict.roles[currentRole] || currentRole;
  const institutionLabel = dict.institutions[institutionType] || institutionType;
  const cardHeadingLevel = headingLevel === 'h1' ? 'h2' : headingLevel === 'h2' ? 'h3' : 'h4';

  return (
    <div className={cn('space-y-6', className)}>
      {/* Accessible Page Header with Breadcrumbs */}
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={breadcrumbs}
        headingLevel={headingLevel}
        badge={
          <Badge variant="primary" className="text-xs">
            {roleLabel}
          </Badge>
        }
        actions={
          actions !== undefined ? (
            actions
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                <Filter className="h-3.5 w-3.5" />
                <span>{isBn ? 'ফিল্টার' : 'Filter'}</span>
              </Button>
              <Button variant="primary" size="sm" className="h-9 gap-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" />
                <span>{isBn ? 'নতুন এন্ট্রি' : 'New Entry'}</span>
              </Button>
            </div>
          )
        }
      />

      {/* Main Scaffold Content */}
      {children || (
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800/60">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <CardTitle
                  headingLevel={cardHeadingLevel}
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  {dict.routeShells.capabilitiesTitle}
                </CardTitle>
              </div>
              <Badge variant="success" className="py-0.5 text-[11px]">
                {dict.routeShells.shellVerifiedBadge}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
              <p className="font-medium text-slate-800 dark:text-slate-200">
                {capabilitiesNotice ||
                  (isBn
                    ? `বর্তমান ভূমিকা: ${roleLabel} (${institutionName} — ${institutionLabel}) হিসেবে এই সেকশনের অনুমোদিত কার্যক্রমে প্রবেশাধিকার নিশ্চিত করা হয়েছে।`
                    : `Active Role: ${roleLabel} (${institutionName} — ${institutionLabel}). Access to authorized operations in this module is confirmed.`)}
              </p>
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'সার্ভার-সাইড রোল ও পারমিশন নীতি (D04 ও M7 এপিআই চুক্তি) অনুযায়ী এই মডিউলের ডেটা গ্রিড ও ফর্মসমূহ পরবর্তী সাব-মাইলেস্টোনে যুক্ত হবে।'
                  : 'Data grids, forms, and workflows in this module will connect via M7 API contracts in alignment with D04 permissions.'}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                {isBn
                  ? 'সক্রিয় নেভিগেশন ও ব্রডক্রাম্ব শেল সক্রিয়'
                  : 'Active Navigation & Breadcrumbs Shell Ready'}
              </span>
              <span className="text-slate-400">Amar School M6.4</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
