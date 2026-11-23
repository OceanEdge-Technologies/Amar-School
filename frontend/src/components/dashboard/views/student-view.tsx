'use client';

import React from 'react';
import { useLiveDashboardData, withLiveValue } from '@/lib/hooks/use-live-dashboard';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard } from '../metric-card';
import { TodayTimetableTable } from '../today-timetable-table';
import { QuickActions } from '../quick-actions';
import { ActivityFeed } from '../activity-feed';
import type { ClassNoteItem, StudentExamSummaryItem } from '@/types/dashboard';
import { STUDENT_METRICS, STUDENT_QUICK_ACTIONS } from '@/fixtures/sample-dashboard';
import { useI18n } from '@/lib/i18n/context';
import { toBengaliNumeral } from '@/lib/utils';
import { Award, FileText, ArrowRight, Download } from 'lucide-react';

const STUDENT_EXAM_RESULTS: StudentExamSummaryItem[] = [];
const STUDENT_CLASS_NOTES: ClassNoteItem[] = [];

export interface StudentViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function StudentView({ headingLevel = 'h3' }: StudentViewProps) {
  const live = useLiveDashboardData();
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const HeadingTag = headingLevel;

  return (
    <div className="space-y-6">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STUDENT_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={withLiveValue(metric, live)} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Today's Class Routine */}
          <TodayTimetableTable
            title={dict.dashboard.studentRoutine}
            description={dict.dashboard.studentRoutineDesc}
            headingLevel={headingLevel}
          />

          {/* Published Term Exam Results */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between pb-3">
              <div>
                <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  <Award
                    className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{dict.dashboard.latestResults}</span>
                </HeadingTag>
                <CardDescription className="mt-1">
                  {dict.dashboard.latestResultsDesc}
                </CardDescription>
              </div>
              <Link href="/exams">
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

            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {STUDENT_EXAM_RESULTS.length === 0 && (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {isBn ? 'এখনো কোনো ফলাফল প্রকাশিত হয়নি।' : 'No results published yet.'}
                  </p>
                )}
                {STUDENT_EXAM_RESULTS.map((res) => {
                  const subjectStr = isBn ? res.subjectBn : res.subjectEn;
                  const marksStr = isBn
                    ? `${toBengaliNumeral(res.marksObtained)} / ${toBengaliNumeral(res.totalMarks)}`
                    : `${res.marksObtained} / ${res.totalMarks}`;

                  return (
                    <div
                      key={res.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {subjectStr}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isBn ? 'প্রাপ্ত নম্বর:' : 'Marks:'} {marksStr}
                        </p>
                      </div>
                      <Badge variant="success" className="px-2 py-0.5 text-xs font-bold">
                        {res.grade}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Recent Class Notes & Handouts */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between pb-3">
              <div>
                <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  <FileText
                    className="h-5 w-5 text-teal-600 dark:text-teal-400"
                    aria-hidden="true"
                  />
                  <span>{dict.dashboard.classNotes}</span>
                </HeadingTag>
                <CardDescription className="mt-1">{dict.dashboard.classNotesDesc}</CardDescription>
              </div>
              <Link href="/notes">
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
              {STUDENT_CLASS_NOTES.length === 0 && (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {isBn ? 'এখনো কোনো নোট শেয়ার করা হয়নি।' : 'No class notes shared yet.'}
                </p>
              )}
              {STUDENT_CLASS_NOTES.map((note) => {
                const noteTitle = isBn ? note.titleBn : note.titleEn;
                const noteTeacher = isBn ? note.teacherNameBn : note.teacherNameEn;

                return (
                  <div
                    key={note.id}
                    className="flex flex-col gap-2 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {noteTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {noteTeacher} • {note.fileType} ({note.fileSize}) • {note.uploadedAt}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 self-end sm:self-center"
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dict.dashboard.download}</span>
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Quick Actions */}
          <QuickActions actions={STUDENT_QUICK_ACTIONS} headingLevel={headingLevel} />

          {/* Student Activity Timeline */}
          <ActivityFeed activities={[]} headingLevel={headingLevel} />
        </div>
      </div>
    </div>
  );
}
