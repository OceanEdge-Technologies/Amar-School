'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLiveDashboardData, withLiveValue } from '@/lib/hooks/use-live-dashboard';
import { useOptionalSession } from '@/lib/session/session-context';
import { useI18n } from '@/lib/i18n/context';
import { timetableService } from '@/lib/api/timetable-service';
import { classSubjectService } from '@/lib/api/class-subject-service';
import type { ClassSubjectRecord, TimetableAssignmentRecord } from '@/lib/api/types';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard } from '../metric-card';
import { TodayTimetableTable } from '../today-timetable-table';
import { QuickActions } from '../quick-actions';
import { TEACHER_METRICS, TEACHER_QUICK_ACTIONS } from '@/fixtures/sample-dashboard';
import {
  formatDurationLabel,
  formatShortTime,
  summarizeSchedule,
  weekdayLabel,
} from '../schedule-utils';
import { toBengaliNumeral } from '@/lib/utils';
import { BookOpen, CalendarClock, CheckCircle2, ClipboardCheck, Sparkles } from 'lucide-react';

export interface TeacherViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function TeacherView({ headingLevel = 'h3' }: TeacherViewProps) {
  const live = useLiveDashboardData();
  const session = useOptionalSession();
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  const [assignments, setAssignments] = useState<TimetableAssignmentRecord[]>([]);
  const [classSubjects, setClassSubjects] = useState<ClassSubjectRecord[]>([]);
  const [now, setNow] = useState<Date | null>(null);

  const activeMembershipId = session?.activeMembership?.id ?? null;
  const teacherDisplayName = session?.user?.name?.trim() || (isBn ? 'শিক্ষক' : 'Teacher');

  useEffect(() => {
    let ignore = false;

    Promise.resolve().then(() => {
      if (!ignore) setNow(new Date());
    });
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);

    async function loadTeacherContext() {
      const [timetableRes, subjectsRes] = await Promise.allSettled([
        timetableService.getAssignments({ limit: 100 }),
        classSubjectService.list({ is_active: true, limit: 100 }),
      ]);
      if (ignore) return;
      if (timetableRes.status === 'fulfilled' && timetableRes.value?.results) {
        setAssignments(timetableRes.value.results);
      }
      if (subjectsRes.status === 'fulfilled' && subjectsRes.value?.results) {
        setClassSubjects(subjectsRes.value.results);
      }
    }

    void loadTeacherContext();
    return () => {
      ignore = true;
      window.clearInterval(timer);
    };
  }, []);

  const assignedClassSubjects = useMemo(() => {
    const unique = new Map<string, { className: string; subjectName: string }>();

    for (const cs of classSubjects) {
      const isAssigned =
        activeMembershipId !== null &&
        cs.teachers.some(
          (teacher) => teacher.teacher_membership_id === activeMembershipId && teacher.is_active,
        );
      if (isAssigned) {
        unique.set(`${cs.class_id}:${cs.subject_id}`, {
          className: cs.class_name,
          subjectName: cs.subject_name,
        });
      }
    }

    for (const item of assignments) {
      if (!unique.has(`${item.class_id}:${item.subject_id}`)) {
        unique.set(`${item.class_id}:${item.subject_id}`, {
          className: item.class_name,
          subjectName: item.subject_name,
        });
      }
    }

    return Array.from(unique.values());
  }, [activeMembershipId, assignments, classSubjects]);

  const scheduleSummary = useMemo(
    () => (now ? summarizeSchedule(assignments, now) : null),
    [assignments, now],
  );

  const todayIso = now ? now.toISOString().slice(0, 10) : '';
  const progressPercent =
    scheduleSummary && scheduleSummary.todayTotal > 0
      ? Math.round((scheduleSummary.todayCompleted / scheduleSummary.todayTotal) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Personalized Teacher Welcome + Next Class Spotlight */}
      <Card className="overflow-hidden border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 dark:border-emerald-900/60 dark:from-emerald-950/50 dark:via-slate-900 dark:to-teal-950/30">
        <CardContent className="p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" className="gap-1">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>{isBn ? 'আমার শিক্ষাদান প্যানেল' : 'My Teaching Hub'}</span>
                </Badge>
                {session?.institutionName && (
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {session.institutionName}
                  </span>
                )}
              </div>

              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                  {isBn ? `স্বাগতম, ${teacherDisplayName}` : `Welcome back, ${teacherDisplayName}`}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {assignedClassSubjects.length > 0
                    ? isBn
                      ? `আপনার নির্ধারিত ${toBengaliNumeral(assignedClassSubjects.length)}টি ক্লাস ও বিষয় এবং আজকের রুটিন এখানে সাজানো আছে।`
                      : `Your ${assignedClassSubjects.length} assigned classes & subjects and today's teaching plan are ready.`
                    : isBn
                      ? 'আপনার নির্ধারিত শ্রেণি, রুটিন এবং তাৎক্ষণিক হাজিরা এক নজরে দেখুন।'
                      : 'View your assigned classes, schedule, and quick attendance tools in one place.'}
                </p>
              </div>

              {assignedClassSubjects.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {assignedClassSubjects.slice(0, 6).map((item) => (
                    <span
                      key={`${item.className}-${item.subjectName}`}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white/90 px-2.5 py-1 text-xs font-medium text-emerald-900 shadow-2xs dark:border-emerald-800 dark:bg-slate-900/80 dark:text-emerald-200"
                    >
                      <BookOpen className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {item.className} · {item.subjectName}
                      </span>
                    </span>
                  ))}
                  {assignedClassSubjects.length > 6 && (
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      +{assignedClassSubjects.length - 6}
                    </span>
                  )}
                </div>
              )}

              {scheduleSummary && scheduleSummary.todayTotal > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      {isBn
                        ? `আজকের ক্লাস অগ্রগতি: ${toBengaliNumeral(scheduleSummary.todayCompleted)} / ${toBengaliNumeral(scheduleSummary.todayTotal)}`
                        : `Today's teaching progress: ${scheduleSummary.todayCompleted} / ${scheduleSummary.todayTotal} completed`}
                    </span>
                    <span>{progressPercent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Next / Current Class Spotlight */}
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-emerald-200 bg-white/95 p-4 shadow-sm dark:border-emerald-800/70 dark:bg-slate-900/90">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
                    <CalendarClock className="h-4 w-4" aria-hidden="true" />
                    {scheduleSummary?.nextMatch?.isLive
                      ? isBn
                        ? 'এখন চলমান ক্লাস'
                        : 'Class Live Now'
                      : isBn
                        ? 'পরবর্তী ক্লাস'
                        : 'Next Class'}
                  </span>
                  {scheduleSummary?.nextMatch && (
                    <Badge
                      variant={scheduleSummary.nextMatch.isLive ? 'success' : 'info'}
                      className="text-[11px]"
                    >
                      {scheduleSummary.nextMatch.isLive
                        ? isBn
                          ? `${formatDurationLabel(scheduleSummary.nextMatch.minutesRemaining, true)} বাকি`
                          : `${formatDurationLabel(scheduleSummary.nextMatch.minutesRemaining, false)} left`
                        : scheduleSummary.nextMatch.isToday
                          ? isBn
                            ? `${formatDurationLabel(scheduleSummary.nextMatch.minutesUntilStart, true)} পর`
                            : `In ${formatDurationLabel(scheduleSummary.nextMatch.minutesUntilStart, false)}`
                          : weekdayLabel(scheduleSummary.nextMatch.assignment.weekday, isBn)}
                    </Badge>
                  )}
                </div>

                {scheduleSummary?.nextMatch ? (
                  <div className="mt-3 space-y-3">
                    <div>
                      <p className="text-base font-bold text-slate-900 dark:text-white">
                        {scheduleSummary.nextMatch.assignment.subject_name}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                        {scheduleSummary.nextMatch.assignment.class_name} ·{' '}
                        {scheduleSummary.nextMatch.assignment.period_name}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatShortTime(scheduleSummary.nextMatch.assignment.start_time)} –{' '}
                        {formatShortTime(scheduleSummary.nextMatch.assignment.end_time)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/attendance?class_id=${encodeURIComponent(scheduleSummary.nextMatch.assignment.class_id)}&period_id=${encodeURIComponent(scheduleSummary.nextMatch.assignment.period)}&date=${todayIso}`}
                        className="flex-1"
                      >
                        <Button variant="primary" size="sm" className="w-full gap-1.5">
                          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                          <span>{isBn ? 'হাজিরা নিন' : 'Take Attendance'}</span>
                        </Button>
                      </Link>
                      <Link href="/timetable">
                        <Button variant="outline" size="sm">
                          {isBn ? 'সম্পূর্ণ রুটিন' : 'Full Routine'}
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {assignments.length > 0
                        ? isBn
                          ? 'আজকের নির্ধারিত সব ক্লাস সম্পন্ন হয়েছে!'
                          : 'All scheduled classes for today are complete!'
                        : isBn
                          ? 'আপনার রুটিন এখনো যুক্ত হয়নি। প্রধান শিক্ষকের সাথে যোগাযোগ করুন।'
                          : 'No timetable slots assigned to you yet.'}
                    </p>
                    <Link href="/timetable" className="inline-block">
                      <Button variant="outline" size="sm">
                        {isBn ? 'রুটিন দেখুন' : 'View Routine'}
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TEACHER_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={withLiveValue(metric, live)} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Today's Teaching Schedule — live timetable rows link to attendance */}
          <TodayTimetableTable headingLevel={headingLevel} />
        </div>

        <div className="space-y-6">
          <QuickActions actions={TEACHER_QUICK_ACTIONS} headingLevel={headingLevel} />
        </div>
      </div>
    </div>
  );
}
