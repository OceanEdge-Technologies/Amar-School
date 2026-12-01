'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { SchedulePeriodItem } from '@/types/dashboard';
import { useI18n } from '@/lib/i18n/context';
import { Clock, ClipboardCheck } from 'lucide-react';

export interface ScheduleTableProps {
  periods: SchedulePeriodItem[];
  title?: string;
  description?: string;
  headingLevel?: 'h2' | 'h3' | 'h4';
  className?: string;
}

export function ScheduleTable({
  periods,
  title,
  description,
  headingLevel = 'h3',
  className,
}: ScheduleTableProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const headingText = title ?? dict.dashboard.mySchedule;
  const descText = description ?? dict.dashboard.myScheduleDesc;

  const HeadingTag = headingLevel;
  const hasAttendanceLinks = periods.some((item) => !!item.attendanceHref);

  const getStatusBadge = (status: SchedulePeriodItem['status']) => {
    switch (status) {
      case 'COMPLETED':
        return <Badge variant="outline">{isBn ? 'সম্পন্ন' : 'Completed'}</Badge>;
      case 'IN_PROGRESS':
        return <Badge variant="success">{isBn ? 'চলমান' : 'In Progress'}</Badge>;
      case 'UPCOMING':
      default:
        return <Badge variant="default">{isBn ? 'আসন্ন' : 'Upcoming'}</Badge>;
    }
  };

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          <Clock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{headingText}</span>
        </HeadingTag>
        <CardDescription>{descText}</CardDescription>
      </CardHeader>

      <CardContent>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3">
                  {isBn ? 'পিরিয়ড ও সময়' : 'Period & Time'}
                </th>
                <th scope="col" className="px-4 py-3">
                  {isBn ? 'বিষয়' : 'Subject'}
                </th>
                <th scope="col" className="px-4 py-3">
                  {isBn ? 'শ্রেণি / শিক্ষক' : 'Target / Room'}
                </th>
                <th scope="col" className="px-4 py-3">
                  {isBn ? 'অবস্থা' : 'Status'}
                </th>
                {hasAttendanceLinks && (
                  <th scope="col" className="px-4 py-3">
                    {isBn ? 'হাজিরা' : 'Attendance'}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {periods.map((item) => {
                const periodStr = isBn ? item.periodBn : item.periodEn;
                const subjectStr = isBn ? item.subjectBn : item.subjectEn;
                const targetStr = isBn ? item.targetBn : item.targetEn;

                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3 font-medium whitespace-nowrap text-slate-900 dark:text-slate-100">
                      <div>{periodStr}</div>
                      <div className="text-xs text-slate-400">{item.time}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                      {subjectStr}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      <div>{targetStr}</div>
                      <div className="text-slate-400">{item.room}</div>
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(item.status)}</td>
                    {item.attendanceHref && (
                      <td className="px-4 py-3">
                        <Link
                          href={item.attendanceHref}
                          aria-label={`${isBn ? 'হাজিরা নিন' : 'Take attendance'}: ${targetStr} · ${periodStr}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-300 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {isBn ? 'হাজিরা নিন' : 'Take attendance'}
                        </Link>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
