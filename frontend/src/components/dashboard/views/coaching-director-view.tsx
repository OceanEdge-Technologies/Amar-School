'use client';

import React from 'react';
import type { BatchSummaryItem } from '@/types/dashboard';
const COACHING_BATCHES_TODAY: BatchSummaryItem[] = [];
import { useLiveDashboardData, withLiveValue } from '@/lib/hooks/use-live-dashboard';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard } from '../metric-card';
import { QuickActions } from '../quick-actions';
import { SchoolJoinCodeCard } from '../school-join-code-card';
import { MembershipApprovals } from '../membership-approvals';
import { ActivityFeed } from '../activity-feed';
import {
  COACHING_DIRECTOR_METRICS,
  COACHING_DIRECTOR_QUICK_ACTIONS,
} from '@/fixtures/sample-dashboard';
import { useI18n } from '@/lib/i18n/context';
import { toBengaliNumeral } from '@/lib/utils';
import { Layers, ArrowRight, Clock } from 'lucide-react';

export interface CoachingDirectorViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function CoachingDirectorView({ headingLevel = 'h3' }: CoachingDirectorViewProps) {
  const live = useLiveDashboardData();
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const HeadingTag = headingLevel;

  return (
    <div className="space-y-6">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {COACHING_DIRECTOR_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={withLiveValue(metric, live)} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Live registration/membership approvals (DEC-07) */}
          <MembershipApprovals />

          {/* Active Coaching Batches Today */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between pb-4">
              <div>
                <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  <Layers className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>{dict.dashboard.batchesToday}</span>
                </HeadingTag>
                <CardDescription className="mt-1">
                  {dict.dashboard.batchesTodayDesc}
                </CardDescription>
              </div>
              <Link href="/batches">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                >
                  <span>{dict.dashboard.viewAll}</span>
                  <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </CardHeader>

            <CardContent className="space-y-3">
              {COACHING_BATCHES_TODAY.length === 0 && (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {isBn ? 'আজ কোনো ব্যাচ নির্ধারিত নেই।' : 'No batches scheduled today.'}
                </p>
              )}
              {COACHING_BATCHES_TODAY.map((batch) => {
                const name = isBn ? batch.nameBn : batch.nameEn;
                const subject = isBn ? batch.subjectBn : batch.subjectEn;
                const enrolledStr = isBn
                  ? toBengaliNumeral(batch.enrolledCount)
                  : String(batch.enrolledCount);
                const capStr = isBn
                  ? toBengaliNumeral(batch.maxCapacity)
                  : String(batch.maxCapacity);
                const attRateStr = isBn
                  ? `${toBengaliNumeral(batch.attendanceTodayPercent)}%`
                  : `${batch.attendanceTodayPercent}%`;

                return (
                  <div
                    key={batch.id}
                    className="flex flex-col gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {name}
                        </span>
                        <Badge variant="outline" className="text-xs">
                          {subject}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{batch.schedule}</span>
                        <span>•</span>
                        <span>
                          {isBn ? 'আসন:' : 'Capacity:'} {enrolledStr} / {capStr}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <div className="text-right">
                        <div className="text-xs text-slate-400">
                          {dict.dashboard.attendanceRate}
                        </div>
                        <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          {attRateStr}
                        </div>
                      </div>
                      <Link href="/attendance">
                        <Button variant="outline" size="sm">
                          {isBn ? 'হাজিরা' : 'Attendance'}
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* School Join Code for adding students, teachers & staff */}
          <SchoolJoinCodeCard />

          {/* Quick Actions */}
          <QuickActions actions={COACHING_DIRECTOR_QUICK_ACTIONS} headingLevel={headingLevel} />

          {/* Activity Feed */}
          <ActivityFeed activities={[]} headingLevel={headingLevel} />
        </div>
      </div>
    </div>
  );
}
