'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { QuickActionItem } from '@/types/dashboard';
import { useI18n } from '@/lib/i18n/context';
import {
  Users,
  Calendar,
  FileText,
  Layers,
  BookOpen,
  UserCheck,
  Archive,
  Settings,
  BarChart3,
  ArrowRight,
  Zap,
} from 'lucide-react';

export interface QuickActionsProps {
  actions: QuickActionItem[];
  title?: string;
  description?: string;
  headingLevel?: 'h2' | 'h3' | 'h4';
  className?: string;
}

const ACTION_ICONS = {
  attendance: Users,
  leave: Calendar,
  exam: FileText,
  note: FileText,
  document: Archive,
  class: BookOpen,
  batch: Layers,
  student: UserCheck,
  settings: Settings,
  report: BarChart3,
};

export function QuickActions({
  actions,
  title,
  description,
  headingLevel = 'h3',
  className,
}: QuickActionsProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const headingText = title ?? dict.dashboard.quickActions;
  const descText = description ?? dict.dashboard.quickActionsDesc;

  const HeadingTag = headingLevel;

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          <Zap className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{headingText}</span>
        </HeadingTag>
        <CardDescription>{descText}</CardDescription>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-1 gap-3">
          {actions.map((action) => {
            const actionTitle = isBn ? action.titleBn : action.titleEn;
            const actionDesc = isBn ? action.descriptionBn : action.descriptionEn;
            const Icon = ACTION_ICONS[action.iconKey] ?? Zap;

            return (
              <Link
                key={action.id}
                href={action.href}
                className="group relative flex items-start gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition-all hover:border-emerald-300 hover:bg-emerald-50/30 hover:shadow-sm focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 focus:outline-hidden dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-800 dark:hover:bg-slate-800/60"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 transition-colors group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-900/60 dark:text-emerald-300">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5 pr-4">
                  <p className="text-sm font-semibold break-words text-slate-900 group-hover:text-emerald-900 dark:text-slate-100 dark:group-hover:text-emerald-300">
                    {actionTitle}
                  </p>
                  <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                    {actionDesc}
                  </p>
                </div>
                <ArrowRight
                  className="absolute top-4 right-3 h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:text-slate-600 dark:group-hover:text-emerald-400"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
