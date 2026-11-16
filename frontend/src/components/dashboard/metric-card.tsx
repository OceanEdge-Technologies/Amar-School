'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { DashboardMetric } from '@/types/dashboard';
import { useI18n } from '@/lib/i18n/context';
import {
  Users,
  GraduationCap,
  Calendar,
  FileText,
  Layers,
  UserCheck,
  FileCheck,
  Activity,
  BookOpen,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from 'lucide-react';

export interface MetricCardProps {
  metric: DashboardMetric;
  className?: string;
  loading?: boolean;
}

const ICON_MAP = {
  attendance: Users,
  teacher: GraduationCap,
  leave: Calendar,
  exam: FileText,
  batch: Layers,
  student: UserCheck,
  document: FileCheck,
  activity: Activity,
  class: BookOpen,
  clock: Clock,
};

const VARIANT_STYLES = {
  default: {
    bg: 'bg-slate-50 dark:bg-slate-800/60',
    iconBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    border: 'border-slate-200 dark:border-slate-800',
  },
  primary: {
    bg: 'bg-emerald-50/50 dark:bg-emerald-950/20',
    iconBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-900/40',
  },
  success: {
    bg: 'bg-teal-50/50 dark:bg-teal-950/20',
    iconBg: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-300',
    border: 'border-teal-200 dark:border-teal-900/40',
  },
  warning: {
    bg: 'bg-amber-50/40 dark:bg-amber-950/20',
    iconBg: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-900/40',
  },
  info: {
    bg: 'bg-sky-50/50 dark:bg-sky-950/20',
    iconBg: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-300',
    border: 'border-sky-200 dark:border-sky-900/40',
  },
};

export function MetricCard({ metric, className, loading = false }: MetricCardProps) {
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  const title = isBn ? metric.titleBn : metric.titleEn;
  const unit = isBn ? metric.unitBn : metric.unitEn;
  const subtext = isBn ? metric.subtextBn : metric.subtextEn;
  const trendLabel = metric.trend ? (isBn ? metric.trend.labelBn : metric.trend.labelEn) : null;

  const Icon = ICON_MAP[metric.iconKey] ?? Activity;
  const styles = VARIANT_STYLES[metric.variant ?? 'default'];

  if (loading) {
    return (
      <Card
        className={cn('p-5 shadow-xs transition-shadow', styles.bg, styles.border, className)}
        aria-busy="true"
        aria-label={isBn ? 'তথ্য লোড হচ্ছে...' : 'Loading metric...'}
      >
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <div className="h-4 w-28 animate-pulse rounded-md bg-slate-200 dark:bg-slate-700" />
            <div className="h-8 w-20 animate-pulse rounded-md bg-slate-300 dark:bg-slate-600" />
          </div>
          <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
        </div>
        <div className="mt-4 h-3 w-36 animate-pulse rounded-md bg-slate-200 dark:bg-slate-700" />
      </Card>
    );
  }

  const content = (
    <Card
      className={cn(
        'group relative overflow-hidden p-5 shadow-xs transition-all hover:shadow-md',
        styles.bg,
        styles.border,
        metric.href && 'cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-700',
        className,
      )}
      role="region"
      aria-label={`${title}: ${metric.value} ${unit ?? ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            {title}
          </p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {metric.value}
            </span>
            {unit && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{unit}</span>
            )}
          </div>
        </div>

        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105',
            styles.iconBg,
          )}
          aria-hidden="true"
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2 dark:border-slate-800/60">
        {subtext && (
          <p className="line-clamp-1 text-xs text-slate-600 dark:text-slate-400">{subtext}</p>
        )}

        {metric.trend && (
          <div
            className={cn(
              'flex items-center gap-1 text-xs font-medium',
              metric.trend.direction === 'up' && 'text-emerald-700 dark:text-emerald-400',
              metric.trend.direction === 'down' && 'text-rose-700 dark:text-rose-400',
              metric.trend.direction === 'neutral' && 'text-slate-600 dark:text-slate-400',
            )}
          >
            {metric.trend.direction === 'up' && <ArrowUpRight className="h-3.5 w-3.5" />}
            {metric.trend.direction === 'down' && <ArrowDownRight className="h-3.5 w-3.5" />}
            {metric.trend.direction === 'neutral' && <Minus className="h-3.5 w-3.5" />}
            <span>{trendLabel}</span>
          </div>
        )}
      </div>
    </Card>
  );

  if (metric.href) {
    return (
      <Link
        href={metric.href}
        className="block rounded-xl focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 focus:outline-hidden"
      >
        {content}
      </Link>
    );
  }

  return content;
}
