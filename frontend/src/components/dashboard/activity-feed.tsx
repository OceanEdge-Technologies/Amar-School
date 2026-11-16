'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { RecentActivityItem } from '@/types/dashboard';
import { useI18n } from '@/lib/i18n/context';
import { Activity, Clock, CheckCircle2, FileText, Calendar, Archive } from 'lucide-react';

export interface ActivityFeedProps {
  activities: RecentActivityItem[];
  title?: string;
  description?: string;
  headingLevel?: 'h2' | 'h3' | 'h4';
  className?: string;
}

const CATEGORY_ICONS = {
  ATTENDANCE: CheckCircle2,
  LEAVE: Calendar,
  EXAM: FileText,
  DOCUMENT: Archive,
  NOTE: FileText,
  REGISTRATION: Activity,
};

export function ActivityFeed({
  activities,
  title,
  description,
  headingLevel = 'h3',
  className,
}: ActivityFeedProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const headingText = title ?? dict.dashboard.recentActivity;
  const descText = description ?? dict.dashboard.recentActivityDesc;

  const HeadingTag = headingLevel;

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          <Activity className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          <span>{headingText}</span>
        </HeadingTag>
        <CardDescription>{descText}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {activities.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500">
            {isBn ? 'সাম্প্রতিক কোনো কার্যক্রম নেই' : 'No recent activities'}
          </p>
        ) : (
          <div className="relative space-y-6 pl-6 before:absolute before:top-2 before:bottom-0 before:left-2.5 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
            {activities.map((item) => {
              const itemTitle = isBn ? item.titleBn : item.titleEn;
              const itemDesc = isBn ? item.descriptionBn : item.descriptionEn;
              const badgeLabel = item.statusBadge
                ? isBn
                  ? item.statusBadge.labelBn
                  : item.statusBadge.labelEn
                : null;

              const Icon = CATEGORY_ICONS[item.category] ?? Activity;

              return (
                <div key={item.id} className="relative space-y-1">
                  {/* Timeline bullet icon */}
                  <div className="absolute top-0.5 -left-6 flex h-5 w-5 items-center justify-center rounded-full bg-white ring-2 ring-emerald-500 dark:bg-slate-900">
                    <Icon
                      className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {itemTitle}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{item.timestamp}</span>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {itemDesc}
                  </p>

                  {badgeLabel && (
                    <div className="pt-0.5">
                      <Badge
                        variant={item.statusBadge?.variant ?? 'outline'}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {badgeLabel}
                      </Badge>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
