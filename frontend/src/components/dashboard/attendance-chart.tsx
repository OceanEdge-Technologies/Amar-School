'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AttendanceBreakdownItem } from '@/types/dashboard';
import { useI18n } from '@/lib/i18n/context';
import { toBengaliNumeral } from '@/lib/utils';
import { Users, ArrowRight } from 'lucide-react';

export interface AttendanceChartProps {
  items: AttendanceBreakdownItem[];
  title?: string;
  description?: string;
  headingLevel?: 'h2' | 'h3' | 'h4';
  className?: string;
}

export function AttendanceChart({
  items,
  title,
  description,
  headingLevel = 'h3',
  className,
}: AttendanceChartProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const headingText = title ?? dict.dashboard.classBreakdown;
  const descText = description ?? dict.dashboard.classBreakdownDesc;

  const HeadingTag = headingLevel;

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between pb-4">
        <div>
          <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <Users className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>{headingText}</span>
          </HeadingTag>
          <CardDescription className="mt-1">{descText}</CardDescription>
        </div>
        <Link href="/attendance">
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

      <CardContent className="space-y-4">
        {/* Visual Progress Bar Chart */}
        <div className="space-y-3" aria-hidden="true">
          {items.map((item) => {
            const name = isBn ? item.nameBn : item.nameEn;
            const rateStr = isBn ? `${toBengaliNumeral(item.rate)}%` : `${item.rate}%`;
            const presentStr = isBn ? toBengaliNumeral(item.present) : String(item.present);
            const totalStr = isBn ? toBengaliNumeral(item.total) : String(item.total);

            // Color variation based on rate
            const barColor =
              item.rate >= 95
                ? 'bg-emerald-600 dark:bg-emerald-500'
                : item.rate >= 90
                  ? 'bg-teal-600 dark:bg-teal-500'
                  : 'bg-amber-600 dark:bg-amber-500';

            return (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-800 dark:text-slate-200">{name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      {presentStr} / {totalStr}
                    </span>
                    <Badge
                      variant={item.rate >= 92 ? 'success' : 'outline'}
                      className="px-1.5 py-0 text-[11px] font-semibold"
                    >
                      {rateStr}
                    </Badge>
                  </div>
                </div>

                {/* Bar Container */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                    style={{ width: `${Math.min(item.rate, 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Screen Reader Accessible Data Table */}
        <div className="sr-only">
          <table>
            <caption>{headingText}</caption>
            <thead>
              <tr>
                <th scope="col">{isBn ? 'শ্রেণি / ব্যাচ' : 'Class / Batch'}</th>
                <th scope="col">{isBn ? 'উপস্থিত' : 'Present'}</th>
                <th scope="col">{isBn ? 'মোট শিক্ষার্থী' : 'Total Students'}</th>
                <th scope="col">{isBn ? 'উপস্থিতি হার' : 'Attendance Rate'}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{isBn ? item.nameBn : item.nameEn}</td>
                  <td>{item.present}</td>
                  <td>{item.total}</td>
                  <td>{item.rate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
