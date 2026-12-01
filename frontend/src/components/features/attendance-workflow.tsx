'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { attendanceService } from '@/lib/api/attendance-service';
import { academicService } from '@/lib/api/academic-service';
import {
  AcademicClassRecord,
  AttendancePeriodRecord,
  AttendanceRecordItem,
  EnrollmentRecord,
} from '@/lib/api/types';
import { formatNumber } from '@/lib/i18n/formatters';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Calendar,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Loader2,
  Settings2,
  RefreshCw,
} from 'lucide-react';

type RosterStatus = 'PRESENT' | 'ABSENT' | 'APPROVED_LEAVE';

interface RosterRow {
  enrollmentId: string;
  studentName: string;
  rollNumber: string;
  recordId: string | null;
  status: RosterStatus;
}

const RECORD_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR', 'TEACHER'];
const PERIOD_MANAGE_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR'];

const STATUS_LABELS: Record<RosterStatus, { bn: string; en: string }> = {
  PRESENT: { bn: 'উপস্থিত', en: 'Present' },
  ABSENT: { bn: 'অনুপস্থিত', en: 'Absent' },
  APPROVED_LEAVE: { bn: 'অনুমোদিত ছুটি', en: 'Approved Leave' },
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface AttendanceWorkflowProps {
  initialClassId?: string;
  initialPeriodId?: string;
  initialDate?: string;
}

export function AttendanceWorkflow({
  initialClassId,
  initialPeriodId,
  initialDate,
}: AttendanceWorkflowProps) {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const isStudent = currentRole === 'STUDENT';
  const canRecord = RECORD_ROLES.includes(currentRole);
  const canManagePeriods = PERIOD_MANAGE_ROLES.includes(currentRole);

  const [date, setDate] = useState(initialDate ?? '');
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [periods, setPeriods] = useState<AttendancePeriodRecord[]>([]);
  const [selectedClass, setSelectedClass] = useState(initialClassId ?? '');
  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriodId ?? '');
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isPeriodDialogOpen, setIsPeriodDialogOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [studentSummary, setStudentSummary] = useState<RosterRow[]>([]);
  const [studentTotals, setStudentTotals] = useState<{
    present: number;
    absent: number;
    leave: number;
    rate: number;
  } | null>(null);
  const [periodForm, setPeriodForm] = useState({
    name: '',
    periodNumber: '',
    startTime: '08:00',
    endTime: '08:45',
  });
  const [isSavingPeriod, setIsSavingPeriod] = useState(false);
  const [history, setHistory] = useState<AttendanceRecordItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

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

  // Load classes and periods once. The attendance date is set after mount so
  // server prerendering and the browser cannot disagree on "today".
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDate((prev) => prev || todayIso());
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadBasics() {
      const [classesResult, periodsResult] = await Promise.allSettled([
        academicService.getClasses({ is_active: true }),
        attendanceService.getPeriods({ is_active: true }),
      ]);
      if (ignore) return;
      if (classesResult.status === 'fulfilled') {
        setClasses(classesResult.value);
        setSelectedClass((prev) =>
          classesResult.value.some((item) => item.id === prev)
            ? prev
            : (classesResult.value[0]?.id ?? ''),
        );
      }
      if (periodsResult.status === 'fulfilled') {
        setPeriods(periodsResult.value);
        setSelectedPeriod((prev) =>
          periodsResult.value.some((item) => item.id === prev)
            ? prev
            : (periodsResult.value[0]?.id ?? ''),
        );
      }
      setIsLoading(false);
    }
    loadBasics();
    return () => {
      ignore = true;
    };
  }, []);

  const loadRoster = useCallback(async () => {
    if (!selectedClass || !selectedPeriod || !date || isStudent) return;
    setIsLoading(true);
    try {
      const [enrollmentsResult, recordsResult] = await Promise.allSettled([
        academicService.getEnrollments({ class_id: selectedClass, status: 'ACTIVE' }),
        attendanceService.getRecords({
          date,
          class_id: selectedClass,
          period_id: selectedPeriod,
          limit: 100,
        }),
      ]);

      const enrollments: EnrollmentRecord[] =
        enrollmentsResult.status === 'fulfilled' ? enrollmentsResult.value : [];
      const existing = recordsResult.status === 'fulfilled' ? recordsResult.value.results : [];
      const byEnrollment = new Map(existing.map((record) => [record.enrollment_id, record]));

      setRoster(
        enrollments.map((enrollment) => {
          const record = byEnrollment.get(enrollment.id);
          return {
            enrollmentId: enrollment.id,
            studentName:
              enrollment.student_name ||
              (isBn ? `শিক্ষার্থী #${enrollment.student}` : `Student #${enrollment.student}`),
            rollNumber: enrollment.roll_number || '',
            recordId: record?.id ?? null,
            status: (record?.status as RosterStatus) ?? 'PRESENT',
          };
        }),
      );
      if (recordsResult.status === 'rejected') {
        const message =
          recordsResult.reason instanceof Error ? recordsResult.reason.message : 'Load failed';
        showFeedback(
          null,
          isBn ? `উপস্থিতি লোড করা যায়নি: ${message}` : `Failed to load attendance: ${message}`,
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [date, isBn, isStudent, selectedClass, selectedPeriod, showFeedback]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRoster();
  }, [loadRoster]);

  const loadHistory = useCallback(async () => {
    if (isStudent) return;
    setIsLoadingHistory(true);
    try {
      const response = await attendanceService.getRecords({ limit: 100 });
      setHistory(response.results);
    } catch {
      setHistory([]);
    } finally {
      setIsLoadingHistory(false);
    }
  }, [isStudent]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadHistory();
  }, [loadHistory]);

  // Student read-only history and summary.
  useEffect(() => {
    if (!isStudent) return;
    let ignore = false;
    async function loadStudentView() {
      setIsLoading(true);
      const [recordsResult, summaryResult] = await Promise.allSettled([
        attendanceService.getRecords({ limit: 100 }),
        attendanceService.getSummary(),
      ]);
      if (ignore) return;
      if (recordsResult.status === 'fulfilled') {
        setStudentSummary(
          recordsResult.value.results.map((record) => ({
            enrollmentId: record.enrollment_id,
            studentName: record.student_name,
            rollNumber: `${record.attendance_date} · ${record.period_name}`,
            recordId: record.id,
            status: record.status,
          })),
        );
      }
      if (summaryResult.status === 'fulfilled') {
        const row = summaryResult.value.results[0];
        if (row) {
          setStudentTotals({
            present: row.present,
            absent: row.absent,
            leave: row.approved_leave,
            rate: row.attendance_percentage,
          });
        }
      }
      setIsLoading(false);
    }
    loadStudentView();
    return () => {
      ignore = true;
    };
  }, [isStudent]);

  const presentCount = roster.filter((row) => row.status === 'PRESENT').length;
  const absentCount = roster.filter((row) => row.status === 'ABSENT').length;
  const leaveCount = roster.filter((row) => row.status === 'APPROVED_LEAVE').length;
  const attendanceRate = roster.length > 0 ? Math.round((presentCount / roster.length) * 100) : 0;
  const updateStatus = (enrollmentId: string, status: RosterStatus) => {
    if (!canRecord) return;
    setRoster((prev) =>
      prev.map((row) => (row.enrollmentId === enrollmentId ? { ...row, status } : row)),
    );
  };

  const markAllPresent = () => {
    if (!canRecord) return;
    setRoster((prev) => prev.map((row) => ({ ...row, status: 'PRESENT' })));
  };

  const handleSubmit = async () => {
    setIsConfirmOpen(false);
    if (!canRecord || !selectedClass || !selectedPeriod) return;
    setIsSubmitting(true);
    try {
      const result = await attendanceService.bulkRecord({
        attendance_date: date,
        class_id: selectedClass,
        period_id: selectedPeriod,
        records: roster.map((row) => ({
          enrollment_id: row.enrollmentId,
          status: row.status,
        })),
        correction_reason: correctionReason,
      });
      await loadRoster();
      await loadHistory();
      showFeedback(
        isBn
          ? `উপস্থিতি সফলভাবে সংরক্ষণ ও জমা হয়েছে! নতুন: ${result.created}, সংশোধিত: ${result.updated}, অপরিবর্তিত: ${result.unchanged}`
          : `Attendance saved successfully! Created: ${result.created}, corrected: ${result.updated}, unchanged: ${result.unchanged}`,
        null,
      );
      setCorrectionReason('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Submission failed';
      showFeedback(
        null,
        isBn ? `উপস্থিতি জমা ব্যর্থ হয়েছে: ${message}` : `Attendance submission failed: ${message}`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreatePeriod = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSavingPeriod(true);
    try {
      const created = await attendanceService.createPeriod({
        name: periodForm.name.trim(),
        start_time: periodForm.startTime,
        end_time: periodForm.endTime,
        period_number: periodForm.periodNumber ? Number(periodForm.periodNumber) : null,
      });
      setPeriods((prev) =>
        [...prev, created].sort((a, b) => (a.period_number ?? 0) - (b.period_number ?? 0)),
      );
      setSelectedPeriod((prev) => prev || created.id);
      setIsPeriodDialogOpen(false);
      setPeriodForm({ name: '', periodNumber: '', startTime: '08:00', endTime: '08:45' });
      showFeedback(
        isBn ? 'উপস্থিতি পিরিয়ড সফলভাবে তৈরি হয়েছে।' : 'Attendance period created.',
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create period';
      showFeedback(
        null,
        isBn ? `পিরিয়ড তৈরি ব্যর্থ হয়েছে: ${message}` : `Failed to create period: ${message}`,
      );
    } finally {
      setIsSavingPeriod(false);
    }
  };

  if (isStudent) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label={isBn ? 'উপস্থিত' : 'Present'} value={studentTotals?.present ?? 0} />
          <StatCard label={isBn ? 'অনুপস্থিত' : 'Absent'} value={studentTotals?.absent ?? 0} />
          <StatCard
            label={isBn ? 'অনুমোদিত ছুটি' : 'Approved leave'}
            value={studentTotals?.leave ?? 0}
          />
          <StatCard
            label={isBn ? 'উপস্থিতির হার' : 'Attendance rate'}
            value={`${studentTotals?.rate ?? 0}%`}
          />
        </div>

        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader>
            <CardTitle>{isBn ? 'আমার উপস্থিতি রেকর্ড' : 'My Attendance Records'}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingRow label={isBn ? 'উপস্থিতি লোড হচ্ছে...' : 'Loading attendance...'} />
            ) : studentSummary.length === 0 ? (
              <EmptyState
                title={isBn ? 'কোনো উপস্থিতি রেকর্ড নেই' : 'No attendance records'}
                description={
                  isBn
                    ? 'এখনও কোনো উপস্থিতি রেকর্ড তৈরি হয়নি।'
                    : 'No attendance has been recorded yet.'
                }
                icon={<Calendar className="h-6 w-6" />}
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {studentSummary.map((row) => (
                  <li
                    key={row.recordId ?? row.enrollmentId}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <span className="text-slate-600 dark:text-slate-300">{row.rollNumber}</span>
                    <StatusBadge status={row.status} isBn={isBn} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label={isBn ? 'মোট শিক্ষার্থী' : 'Students'} value={roster.length} />
        <StatCard label={isBn ? 'উপস্থিত' : 'Present'} value={presentCount} />
        <StatCard label={isBn ? 'অনুপস্থিত' : 'Absent'} value={absentCount} />
        <StatCard label={isBn ? 'উপস্থিতির হার' : 'Attendance rate'} value={`${attendanceRate}%`} />
      </div>

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'তারিখ' : 'Date'}
                </label>
                <Input
                  type="date"
                  aria-label={isBn ? 'উপস্থিতির তারিখ' : 'Attendance date'}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শ্রেণি / ব্যাচ' : 'Class / Batch'}
                </label>
                <Select
                  aria-label={isBn ? 'শ্রেণি নির্বাচন' : 'Select class'}
                  value={selectedClass}
                  onChange={(event) => setSelectedClass(event.target.value)}
                  options={classes.map((item) => ({ value: item.id, label: item.name }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'পিরিয়ড' : 'Period'}
                </label>
                <Select
                  aria-label={isBn ? 'পিরিয়ড নির্বাচন' : 'Select period'}
                  value={selectedPeriod}
                  onChange={(event) => setSelectedPeriod(event.target.value)}
                  options={periods.map((period) => ({
                    value: period.id,
                    label: `${period.name} (${period.start_time.slice(0, 5)}–${period.end_time.slice(0, 5)})`,
                  }))}
                />
              </div>
            </div>
            {canManagePeriods && (
              <Button
                variant="outline"
                className="h-10 gap-1.5"
                onClick={() => setIsPeriodDialogOpen(true)}
              >
                <Settings2 className="h-4 w-4" />
                <span>{isBn ? 'পিরিয়ড কনফিগার' : 'Configure periods'}</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>{isBn ? 'দৈনিক উপস্থিতি স্ট্যাটাস' : 'Daily Attendance Status'}</CardTitle>
          {canRecord && (
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={markAllPresent}>
              {isBn ? 'সকলকে উপস্থিত চিহ্নিত করুন' : 'Mark all present'}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <LoadingRow label={isBn ? 'তালিকা লোড হচ্ছে...' : 'Loading roster...'} />
          ) : periods.length === 0 ? (
            <EmptyState
              title={isBn ? 'উপস্থিতি পিরিয়ড কনফিগার করুন' : 'Configure attendance periods'}
              description={
                isBn
                  ? 'উপস্থিতি রেকর্ড করার আগে প্রতিষ্ঠানের পিরিয়ড সময়সূচি তৈরি করুন।'
                  : 'Create the institution period schedule before recording attendance.'
              }
              icon={<Clock className="h-6 w-6" />}
            />
          ) : roster.length === 0 ? (
            <EmptyState
              title={isBn ? 'কোনো শিক্ষার্থী নেই' : 'No students in this class'}
              description={
                isBn
                  ? 'নির্বাচিত শ্রেণিতে সক্রিয় শিক্ষার্থী ভর্তি নেই।'
                  : 'No active enrollments exist for the selected class.'
              }
              icon={<Users className="h-6 w-6" />}
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {roster.map((row) => (
                <div
                  key={row.enrollmentId}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {row.studentName}
                    </span>
                    {row.rollNumber && (
                      <span className="text-xs text-slate-400">#{row.rollNumber}</span>
                    )}
                    {row.recordId && (
                      <Badge variant="outline" className="text-[10px]">
                        {isBn ? 'সংরক্ষিত' : 'Saved'}
                      </Badge>
                    )}
                  </div>
                  <div
                    className="flex flex-wrap gap-2"
                    role="radiogroup"
                    aria-label={row.studentName}
                  >
                    {(Object.keys(STATUS_LABELS) as RosterStatus[]).map((status) => (
                      <button
                        key={status}
                        type="button"
                        role="radio"
                        aria-checked={row.status === status}
                        disabled={!canRecord}
                        onClick={() => updateStatus(row.enrollmentId, status)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          row.status === status
                            ? status === 'PRESENT'
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : status === 'ABSENT'
                                ? 'border-rose-600 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                                : 'border-amber-600 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {isBn ? STATUS_LABELS[status].bn : STATUS_LABELS[status].en}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {roster.length > 0 && canRecord && (
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'সংশোধনের কারণ (ঐচ্ছিক)' : 'Correction reason (optional)'}
                </label>
                <Input
                  aria-label={isBn ? 'সংশোধনের কারণ' : 'Correction reason'}
                  value={correctionReason}
                  onChange={(event) => setCorrectionReason(event.target.value)}
                  placeholder={
                    isBn
                      ? 'পূর্বে রেকর্ড করা উপস্থিতি পরিবর্তনের কারণ'
                      : 'Reason for changing recorded attendance'
                  }
                />
              </div>
              <Button
                variant="primary"
                disabled={isSubmitting || roster.length === 0}
                onClick={() => setIsConfirmOpen(true)}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    <span>{isBn ? 'জমা হচ্ছে...' : 'Submitting...'}</span>
                  </>
                ) : (
                  <span>{isBn ? 'উপস্থিতি জমা দিন' : 'Submit attendance'}</span>
                )}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>{isBn ? 'সাম্প্রতিক উপস্থিতি ইতিহাস' : 'Recent Attendance History'}</CardTitle>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            onClick={() => void loadHistory()}
            disabled={isLoadingHistory}
            aria-label={isBn ? 'ইতিহাস রিফ্রেশ করুন' : 'Refresh history'}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
            {isBn ? 'রিফ্রেশ' : 'Refresh'}
          </Button>
        </CardHeader>
        <CardContent>
          {isLoadingHistory ? (
            <LoadingRow label={isBn ? 'ইতিহাস লোড হচ্ছে...' : 'Loading history...'} />
          ) : history.length === 0 ? (
            <EmptyState
              title={isBn ? 'কোনো ইতিহাস নেই' : 'No history yet'}
              description={
                isBn
                  ? 'এখনো কোনো উপস্থিতি রেকর্ড সংরক্ষিত হয়নি।'
                  : 'No attendance records have been saved yet.'
              }
              icon={<Calendar className="h-6 w-6" />}
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.slice(0, 30).map((record) => (
                <li
                  key={record.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {record.attendance_date} · {record.class_name} · {record.period_name}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      {record.student_name}
                    </span>
                    <StatusBadge status={record.status as RosterStatus} isBn={isBn} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmationDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        onConfirm={handleSubmit}
        title={isBn ? 'উপস্থিতি রেকর্ড নিশ্চিতকরণ' : 'Confirm Attendance Submission'}
        description={
          isBn
            ? `${date} তারিখের ${classes.find((item) => item.id === selectedClass)?.name ?? ''} শ্রেণির উপস্থিতি সংরক্ষণ করা হবে। অনুপস্থিত: ${absentCount}, অনুমোদিত ছুটি: ${leaveCount}।`
            : `Attendance for ${date} will be saved. Absent: ${absentCount}, approved leave: ${leaveCount}.`
        }
        confirmLabel={isBn ? 'জমা দিন' : 'Submit'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
      />

      <Dialog open={isPeriodDialogOpen} onOpenChange={setIsPeriodDialogOpen}>
        <DialogContent onClose={() => setIsPeriodDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'উপস্থিতি পিরিয়ড কনফিগারেশন' : 'Attendance Periods'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'প্রতিষ্ঠানের সময়সূচি অনুযায়ী পিরিয়ড যোগ করুন।'
                : 'Add periods that match the institution schedule.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {periods.map((period) => (
              <div
                key={period.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
              >
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {period.name}
                </span>
                <span className="text-slate-500">
                  {period.start_time.slice(0, 5)}–{period.end_time.slice(0, 5)}
                </span>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreatePeriod}
            className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800"
          >
            <Input
              aria-label={isBn ? 'পিরিয়ডের নাম' : 'Period name'}
              value={periodForm.name}
              onChange={(event) => setPeriodForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder={isBn ? 'পিরিয়ডের নাম (যেমন Period 1)' : 'Period name (e.g. Period 1)'}
              required
            />
            <div className="grid grid-cols-3 gap-2">
              <Input
                type="number"
                aria-label={isBn ? 'পিরিয়ড ক্রম' : 'Period order'}
                min={1}
                value={periodForm.periodNumber}
                onChange={(event) =>
                  setPeriodForm((prev) => ({ ...prev, periodNumber: event.target.value }))
                }
                placeholder={isBn ? 'ক্রম' : 'Order'}
              />
              <Input
                type="time"
                aria-label={isBn ? 'পিরিয়ড শুরু' : 'Period start'}
                value={periodForm.startTime}
                onChange={(event) =>
                  setPeriodForm((prev) => ({ ...prev, startTime: event.target.value }))
                }
              />
              <Input
                type="time"
                aria-label={isBn ? 'পিরিয়ড শেষ' : 'Period end'}
                value={periodForm.endTime}
                onChange={(event) =>
                  setPeriodForm((prev) => ({ ...prev, endTime: event.target.value }))
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsPeriodDialogOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSavingPeriod}>
                {isSavingPeriod
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'যোগ করুন'
                    : 'Add period'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <CardContent className="p-4">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-lg font-bold text-slate-900 dark:text-slate-100">{value}</p>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status, isBn }: { status: RosterStatus; isBn: boolean }) {
  if (status === 'PRESENT') {
    return (
      <Badge variant="success" className="gap-1 text-[11px]">
        <CheckCircle2 className="h-3 w-3" />
        {isBn ? 'উপস্থিত' : 'Present'}
      </Badge>
    );
  }
  if (status === 'ABSENT') {
    return (
      <Badge variant="outline" className="gap-1 border-rose-300 text-[11px] text-rose-700">
        <XCircle className="h-3 w-3" />
        {isBn ? 'অনুপস্থিত' : 'Absent'}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 border-amber-300 text-[11px] text-amber-700">
      <Clock className="h-3 w-3" />
      {isBn ? 'অনুমোদিত ছুটি' : 'Approved leave'}
    </Badge>
  );
}

function LoadingRow({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin" />
      <span>{label}</span>
    </div>
  );
}
