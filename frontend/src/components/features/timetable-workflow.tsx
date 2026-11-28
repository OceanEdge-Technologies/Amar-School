'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { getApiErrorMessage } from '@/lib/api/errors';
import { useSession } from '@/lib/session/session-context';
import { timetableService } from '@/lib/api/timetable-service';
import { academicService } from '@/lib/api/academic-service';
import { classSubjectService } from '@/lib/api/class-subject-service';
import { attendanceService } from '@/lib/api/attendance-service';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  AttendancePeriodRecord,
  ClassSubjectRecord,
  TimetableAssignmentRecord,
} from '@/lib/api/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { formatNumber } from '@/lib/i18n/formatters';
import { CalendarDays, Loader2, Plus, Trash2, AlertCircle, CheckCircle2 } from 'lucide-react';

const MANAGE_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR'];
const WEEKDAYS = [
  { value: 0, bn: 'সোমবার', en: 'Monday' },
  { value: 1, bn: 'মঙ্গলবার', en: 'Tuesday' },
  { value: 2, bn: 'বুধবার', en: 'Wednesday' },
  { value: 3, bn: 'বৃহস্পতিবার', en: 'Thursday' },
  { value: 4, bn: 'শুক্রবার', en: 'Friday' },
  { value: 5, bn: 'শনিবার', en: 'Saturday' },
  { value: 6, bn: 'রবিবার', en: 'Sunday' },
];

export function TimetableWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();
  const canManage = MANAGE_ROLES.includes(currentRole);

  const [assignments, setAssignments] = useState<TimetableAssignmentRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [classSubjects, setClassSubjects] = useState<ClassSubjectRecord[]>([]);
  const [periods, setPeriods] = useState<AttendancePeriodRecord[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    academicYearId: '',
    classId: '',
    subjectId: '',
    teacherMembershipId: '',
    periodId: '',
    weekday: '0',
    effectiveFrom: '',
    effectiveTo: '',
  });

  const showFeedback = useCallback((success: string | null, error: string | null) => {
    setToastMessage(success);
    setErrorMessage(error);
    if (success || error) {
      setTimeout(() => {
        setToastMessage(null);
        setErrorMessage(null);
      }, 5000);
    }
  }, []);

  const loadAssignments = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await timetableService.getAssignments({ limit: 100 });
      setAssignments(response.results);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Load failed';
      showFeedback(
        null,
        isBn ? `রুটিন লোড করা যায়নি: ${message}` : `Failed to load timetable: ${message}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [isBn, showFeedback]);

  useEffect(() => {
    let ignore = false;
    async function loadWorkspace() {
      const results = await Promise.allSettled([
        timetableService.getAssignments({ limit: 100 }),
        academicService.getClasses({ is_active: true }),
        classSubjectService.list({ is_active: true, limit: 100 }),
        attendanceService.getPeriods({ is_active: true }),
        academicService.getAcademicYears(),
      ]);
      if (ignore) return;
      const [assignmentResult, classResult, subjectResult, periodResult, yearResult] = results;
      if (assignmentResult.status === 'fulfilled') setAssignments(assignmentResult.value.results);
      else {
        const message =
          assignmentResult.reason instanceof Error
            ? assignmentResult.reason.message
            : 'Load failed';
        showFeedback(
          null,
          isBn ? `রুটিন লোড করা যায়নি: ${message}` : `Failed to load timetable: ${message}`,
        );
      }
      if (classResult.status === 'fulfilled') setClasses(classResult.value);
      if (subjectResult.status === 'fulfilled') setClassSubjects(subjectResult.value.results);
      if (periodResult.status === 'fulfilled') setPeriods(periodResult.value);
      if (yearResult.status === 'fulfilled') setAcademicYears(yearResult.value);
      setIsLoading(false);
    }
    void loadWorkspace();
    return () => {
      ignore = true;
    };
  }, [isBn, showFeedback]);

  const grouped = useMemo(() => {
    const map = new Map<number, TimetableAssignmentRecord[]>();
    for (const day of WEEKDAYS) map.set(day.value, []);
    for (const assignment of assignments) {
      map.get(assignment.weekday)?.push(assignment);
    }
    for (const rows of map.values()) {
      rows.sort((a, b) => (a.period_number ?? 0) - (b.period_number ?? 0));
    }
    return map;
  }, [assignments]);

  const linksForClass = useMemo(
    () => classSubjects.filter((link) => link.class_id === form.classId && link.is_active),
    [classSubjects, form.classId],
  );

  const selectedLink = useMemo(
    () => linksForClass.find((link) => link.subject_id === form.subjectId) ?? null,
    [linksForClass, form.subjectId],
  );

  const teacherOptions = useMemo(
    () =>
      (selectedLink?.teachers ?? [])
        .filter((teacher) => teacher.is_active)
        .map((teacher) => ({
          value: String(teacher.teacher_membership_id),
          label: teacher.teacher_name,
        })),
    [selectedLink],
  );

  const openCreate = () => {
    const firstClassId = classes[0]?.id ?? '';
    const firstLink = classSubjects.find(
      (link) => link.class_id === firstClassId && link.is_active,
    );
    const firstTeacher = firstLink?.teachers.find((teacher) => teacher.is_active);
    setFormError(null);
    setForm({
      academicYearId:
        academicYears.find((year) => year.is_active)?.id ?? academicYears[0]?.id ?? '',
      classId: firstClassId,
      subjectId: firstLink?.subject_id ?? '',
      teacherMembershipId: firstTeacher ? String(firstTeacher.teacher_membership_id) : '',
      periodId: periods[0]?.id ?? '',
      weekday: '0',
      effectiveFrom: '',
      effectiveTo: '',
    });
    setIsDialogOpen(true);
  };

  const handleClassChange = (classId: string) => {
    const firstLink = classSubjects.find(
      (link) => link.class_id === classId && link.is_active,
    );
    const firstTeacher = firstLink?.teachers.find((teacher) => teacher.is_active);
    setForm((prev) => ({
      ...prev,
      classId,
      subjectId: firstLink?.subject_id ?? '',
      teacherMembershipId: firstTeacher ? String(firstTeacher.teacher_membership_id) : '',
    }));
    setFormError(null);
  };

  const handleSubjectChange = (subjectId: string) => {
    const link = classSubjects.find(
      (item) =>
        item.class_id === form.classId &&
        item.subject_id === subjectId &&
        item.is_active,
    );
    const firstTeacher = link?.teachers.find((teacher) => teacher.is_active);
    setForm((prev) => ({
      ...prev,
      subjectId,
      teacherMembershipId: firstTeacher ? String(firstTeacher.teacher_membership_id) : '',
    }));
    setFormError(null);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.classId) {
      setFormError(isBn ? 'শ্রেণি নির্বাচন করুন।' : 'Select a class.');
      return;
    }
    if (!form.subjectId) {
      setFormError(
        isBn
          ? 'এই শ্রেণিতে কোনো বিষয় যুক্ত নেই। আগে Subjects পেজ থেকে বিষয় যোগ করুন।'
          : 'This class has no linked subjects. Add one from the Subjects page first.',
      );
      return;
    }
    if (!form.teacherMembershipId) {
      setFormError(
        isBn
          ? 'এই শ্রেণি-বিষয়ে শিক্ষক যুক্ত করা নেই। Subjects পেজ থেকে শিক্ষক যোগ করুন।'
          : 'No teacher is assigned to this class subject. Add one from the Subjects page.',
      );
      return;
    }
    setIsSaving(true);
    setFormError(null);
    try {
      const created = await timetableService.createAssignment({
        academic_year_id: form.academicYearId,
        class_id: form.classId,
        subject_id: form.subjectId,
        teacher_membership_id: Number(form.teacherMembershipId),
        period_id: form.periodId,
        weekday: Number(form.weekday),
        effective_from: form.effectiveFrom || null,
        effective_to: form.effectiveTo || null,
      });
      setAssignments((prev) => [...prev, created]);
      setIsDialogOpen(false);
      showFeedback(isBn ? 'রুটিন এন্ট্রি সফলভাবে তৈরি হয়েছে।' : 'Timetable entry created.', null);
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Save failed');
      const localized = isBn
        ? `রুটিন সংরক্ষণ ব্যর্থ: ${message}`
        : `Failed to save timetable entry: ${message}`;
      setFormError(localized);
      showFeedback(null, localized);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await timetableService.deleteAssignment(id);
      setAssignments((prev) => prev.filter((item) => item.id !== id));
      showFeedback(isBn ? 'রুটিন এন্ট্রি মুছে ফেলা হয়েছে।' : 'Timetable entry removed.', null);
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Delete failed');
      showFeedback(null, isBn ? `মুছে ফেলা ব্যর্থ: ${message}` : `Delete failed: ${message}`);
    }
  };

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5" />
          <span>{toastMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'সাপ্তাহিক ক্লাস' : 'Weekly classes'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(assignments.length, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'সক্রিয় পিরিয়ড' : 'Active periods'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(periods.length, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'শিক্ষক' : 'Teachers'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(
                new Set(assignments.map((item) => item.teacher_membership_id)).size,
                isBn ? 'bn' : 'en',
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {canManage && (
        <div className="flex justify-end">
          <Button variant="primary" className="h-10 gap-1.5" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>{isBn ? 'রুটিন এন্ট্রি যোগ করুন' : 'Add timetable entry'}</span>
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'রুটিন লোড হচ্ছে...' : 'Loading timetable...'}</span>
        </div>
      ) : assignments.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো রুটিন নেই' : 'No timetable entries'}
          description={
            isBn
              ? 'পিরিয়ড ও শিক্ষক নির্ধারণ করে সাপ্তাহিক রুটিন তৈরি করুন।'
              : 'Configure periods and teachers to build the weekly schedule.'
          }
          icon={<CalendarDays className="h-6 w-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {WEEKDAYS.map((day) => {
            const rows = grouped.get(day.value) ?? [];
            return (
              <Card
                key={day.value}
                className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold">{isBn ? day.bn : day.en}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {rows.length === 0 ? (
                    <p className="py-3 text-xs text-slate-400">
                      {isBn ? 'কোনো ক্লাস নেই' : 'No classes'}
                    </p>
                  ) : (
                    rows.map((row) => (
                      <div
                        key={row.id}
                        className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {row.period_name}
                          </span>
                          <span className="text-slate-400">
                            {row.start_time.slice(0, 5)}–{row.end_time.slice(0, 5)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-emerald-700 dark:text-emerald-400">
                          {row.subject_name} • {row.class_name}
                        </p>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-slate-500">{row.teacher_name}</span>
                          {canManage && (
                            <button
                              type="button"
                              aria-label={isBn ? 'রুটিন এন্ট্রি মুছুন' : 'Delete timetable entry'}
                              className="text-rose-600 hover:text-rose-700"
                              onClick={() => handleDelete(row.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent onClose={() => setIsDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'রুটিন এন্ট্রি তৈরি' : 'Create Timetable Entry'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'শ্রেণি, বিষয়, শিক্ষক, পিরিয়ড ও বার নির্বাচন করুন।'
                : 'Select class, subject, teacher, period and weekday.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Select
                aria-label={isBn ? 'শিক্ষাবর্ষ' : 'Academic year'}
                value={form.academicYearId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, academicYearId: event.target.value }))
                }
                options={academicYears.map((year) => ({ value: year.id, label: year.name }))}
              />
              <Select
                aria-label={isBn ? 'শ্রেণি' : 'Class'}
                value={form.classId}
                onChange={(event) => handleClassChange(event.target.value)}
                options={classes.map((item) => ({ value: item.id, label: item.name }))}
              />
              <Select
                aria-label={isBn ? 'বিষয়' : 'Subject'}
                value={form.subjectId}
                onChange={(event) => handleSubjectChange(event.target.value)}
                options={linksForClass.map((link) => ({
                  value: link.subject_id,
                  label: link.subject_code
                    ? `${link.subject_name} (${link.subject_code})`
                    : link.subject_name,
                }))}
                placeholder={
                  linksForClass.length === 0
                    ? isBn
                      ? 'এই শ্রেণিতে বিষয় যুক্ত নেই'
                      : 'No subjects linked to this class'
                    : isBn
                      ? 'বিষয় নির্বাচন করুন'
                      : 'Select a subject'
                }
              />
              <Select
                aria-label={isBn ? 'শিক্ষক' : 'Teacher'}
                value={form.teacherMembershipId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, teacherMembershipId: event.target.value }))
                }
                options={teacherOptions}
                placeholder={
                  teacherOptions.length === 0
                    ? isBn
                      ? 'এই বিষয়ে শিক্ষক নেই'
                      : 'No teacher assigned to this subject'
                    : isBn
                      ? 'শিক্ষক নির্বাচন করুন'
                      : 'Select a teacher'
                }
              />
              <Select
                aria-label={isBn ? 'পিরিয়ড' : 'Period'}
                value={form.periodId}
                onChange={(event) => setForm((prev) => ({ ...prev, periodId: event.target.value }))}
                options={periods.map((period) => ({
                  value: period.id,
                  label: `${period.name} (${period.start_time.slice(0, 5)}–${period.end_time.slice(0, 5)})`,
                }))}
              />
              <Select
                aria-label={isBn ? 'বার' : 'Weekday'}
                value={form.weekday}
                onChange={(event) => setForm((prev) => ({ ...prev, weekday: event.target.value }))}
                options={WEEKDAYS.map((day) => ({
                  value: String(day.value),
                  label: isBn ? day.bn : day.en,
                }))}
              />
              <Input
                type="date"
                aria-label={isBn ? 'কার্যকর শুরু' : 'Effective from'}
                value={form.effectiveFrom}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, effectiveFrom: event.target.value }))
                }
              />
              <Input
                type="date"
                aria-label={isBn ? 'কার্যকর শেষ' : 'Effective to'}
                value={form.effectiveTo}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, effectiveTo: event.target.value }))
                }
              />
            </div>
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'সংরক্ষণ করুন'
                    : 'Save entry'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
