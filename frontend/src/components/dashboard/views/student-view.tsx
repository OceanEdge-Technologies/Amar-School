'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLiveDashboardData, withLiveValue } from '@/lib/hooks/use-live-dashboard';
import { useOptionalSession } from '@/lib/session/session-context';
import { studentService } from '@/lib/api/student-service';
import { timetableService } from '@/lib/api/timetable-service';
import { examMarksService } from '@/lib/api/exam-service';
import { noteService } from '@/lib/api/note-service';
import type {
  MyResultRecord,
  NoteRecord,
  StudentProfileRecord,
  TimetableAssignmentRecord,
} from '@/lib/api/types';
import { Card, CardHeader, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard } from '../metric-card';
import { TodayTimetableTable } from '../today-timetable-table';
import { QuickActions } from '../quick-actions';
import { ActivityFeed } from '../activity-feed';
import { STUDENT_METRICS, STUDENT_QUICK_ACTIONS } from '@/fixtures/sample-dashboard';
import { useI18n } from '@/lib/i18n/context';
import {
  formatDurationLabel,
  formatShortTime,
  summarizeSchedule,
  weekdayLabel,
} from '../schedule-utils';
import { Award, FileText, ArrowRight, Download, CalendarClock, GraduationCap } from 'lucide-react';

export interface StudentViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function StudentView({ headingLevel = 'h3' }: StudentViewProps) {
  const live = useLiveDashboardData();
  const session = useOptionalSession();
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const [profile, setProfile] = useState<StudentProfileRecord | null>(null);
  const [assignments, setAssignments] = useState<TimetableAssignmentRecord[]>([]);
  const [myResults, setMyResults] = useState<MyResultRecord[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [now, setNow] = useState<Date | null>(null);

  const HeadingTag = headingLevel;

  useEffect(() => {
    let ignore = false;

    Promise.resolve().then(() => {
      if (!ignore) setNow(new Date());
    });
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);

    async function loadStudentPortal() {
      const [studentsRes, timetableRes, resultsRes, notesRes] = await Promise.allSettled([
        studentService.getStudents({ page_size: 5 }),
        timetableService.getAssignments({ limit: 100 }),
        examMarksService.getMyResults(),
        noteService.getNotes({ limit: 4 }),
      ]);
      if (ignore) return;

      if (studentsRes.status === 'fulfilled' && studentsRes.value?.results?.length > 0) {
        setProfile(studentsRes.value.results[0]);
      }
      if (timetableRes.status === 'fulfilled' && timetableRes.value?.results) {
        setAssignments(timetableRes.value.results);
      }
      if (resultsRes.status === 'fulfilled' && resultsRes.value?.results) {
        setMyResults(resultsRes.value.results);
      }
      if (notesRes.status === 'fulfilled' && notesRes.value?.results) {
        setNotes(notesRes.value.results);
      }
    }

    void loadStudentPortal();
    return () => {
      ignore = true;
      window.clearInterval(timer);
    };
  }, []);

  const scheduleSummary = useMemo(
    () => (now ? summarizeSchedule(assignments, now) : null),
    [assignments, now],
  );

  const studentDisplayName =
    (isBn ? profile?.name_bn || profile?.name_en : profile?.name_en || profile?.name_bn) ||
    profile?.display_name ||
    session?.user?.name ||
    (isBn ? 'শিক্ষার্থী' : 'Student');
  const className =
    profile?.class_name || assignments[0]?.class_name || (isBn ? 'ভর্তিকৃত শ্রেণি' : 'Enrolled Class');

  const handleDownloadNote = async (note: NoteRecord) => {
    try {
      await noteService.triggerBrowserDownload(note.id);
    } catch {
      // Errors handled silently on dashboard shortcut; full feedback lives on /notes
    }
  };

  return (
    <div className="space-y-6">
      {/* Personalized Student Identity + Next Class Spotlight */}
      <Card className="overflow-hidden border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-sky-50/70 dark:border-emerald-900/60 dark:from-emerald-950/40 dark:via-slate-900 dark:to-sky-950/30">
        <CardContent className="p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
            <div className="space-y-2.5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info" className="gap-1">
                  <GraduationCap className="h-3 w-3" aria-hidden="true" />
                  <span>{className}</span>
                </Badge>
                {profile?.student_id && (
                  <Badge variant="outline" className="font-mono text-[11px]">
                    ID: {profile.student_id}
                  </Badge>
                )}
                {profile?.roll_number && (
                  <Badge variant="outline" className="text-[11px]">
                    {isBn ? `রোল: ${profile.roll_number}` : `Roll: ${profile.roll_number}`}
                  </Badge>
                )}
              </div>

              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                {isBn ? `স্বাগতম, ${studentDisplayName}` : `Welcome, ${studentDisplayName}`}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {session?.institutionName
                  ? `${session.institutionName} • ${className}`
                  : isBn
                    ? 'শুধুমাত্র আপনার নিজের শ্রেণির ক্লাস রুটিন, নোট ও ফলাফল এখানে দেখানো হচ্ছে।'
                    : 'Your personal class routine, study notes, and published results are shown below.'}
              </p>
            </div>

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
                        ? 'আমার পরবর্তী ক্লাস'
                        : 'My Next Class'}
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
                  <div className="mt-3 space-y-2">
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {scheduleSummary.nextMatch.assignment.subject_name}
                    </p>
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      {isBn ? 'শিক্ষক:' : 'Teacher:'}{' '}
                      {scheduleSummary.nextMatch.assignment.teacher_name || '—'}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {scheduleSummary.nextMatch.assignment.period_name} ·{' '}
                        {formatShortTime(scheduleSummary.nextMatch.assignment.start_time)} –{' '}
                        {formatShortTime(scheduleSummary.nextMatch.assignment.end_time)}
                      </span>
                      <Link href="/timetable">
                        <Button variant="outline" size="sm">
                          {isBn ? 'আমার রুটিন' : 'My Routine'}
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {assignments.length > 0
                        ? isBn
                          ? 'আজকের নির্ধারিত সব ক্লাস শেষ হয়েছে।'
                          : 'All classes for today have finished.'
                        : isBn
                          ? 'আপনার শ্রেণির রুটিন এখনো প্রকাশ করা হয়নি।'
                          : 'Your class routine has not been published yet.'}
                    </p>
                    <Link href="/timetable" className="inline-block">
                      <Button variant="outline" size="sm">
                        {isBn ? 'সম্পূর্ণ রুটিন দেখুন' : 'View Full Routine'}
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
        {STUDENT_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={withLiveValue(metric, live)} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Today's Class Routine (scoped strictly to this student's class) */}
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
                {myResults.length === 0 && (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {isBn ? 'এখনো কোনো ফলাফল প্রকাশিত হয়নি।' : 'No results published yet.'}
                  </p>
                )}
                {myResults.slice(0, 4).map((res) => (
                  <div
                    key={res.exam_id}
                    className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {res.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isBn ? 'প্রাপ্ত নম্বর:' : 'Marks:'}{' '}
                        {res.marks_obtained !== null && res.maximum_marks !== null
                          ? `${res.marks_obtained} / ${res.maximum_marks}`
                          : '—'}
                      </p>
                    </div>
                    <Badge variant="success" className="px-2 py-0.5 text-xs font-bold">
                      {res.percentage ? `${res.percentage}%` : res.entry_status}
                    </Badge>
                  </div>
                ))}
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
              {notes.length === 0 && (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {isBn ? 'এখনো কোনো নোট শেয়ার করা হয়নি।' : 'No class notes shared yet.'}
                </p>
              )}
              {notes.map((note) => (
                <div
                  key={note.id}
                  className="flex flex-col gap-2 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {note.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {note.created_by_name} • {note.subject_name} • {note.class_name}
                    </p>
                  </div>
                  {note.file ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 self-end sm:self-center"
                      onClick={() => void handleDownloadNote(note)}
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dict.dashboard.download}</span>
                    </Button>
                  ) : (
                    <Link href="/notes" className="shrink-0 self-end sm:self-center">
                      <Button variant="outline" size="sm">
                        <span>{isBn ? 'দেখুন' : 'Open'}</span>
                      </Button>
                    </Link>
                  )}
                </div>
              ))}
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
