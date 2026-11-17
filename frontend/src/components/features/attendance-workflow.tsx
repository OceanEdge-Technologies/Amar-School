'use client';

import React, { useState, useMemo } from 'react';
import { SAMPLE_ATTENDANCE_ROSTER } from '@/fixtures/sample-features';
import { AttendanceRecord } from '@/types/features';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import {
  Calendar,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  AlertCircle,
  FileCheck,
  Sparkles,
} from 'lucide-react';

export function AttendanceWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [date, setDate] = useState('2026-11-16');
  const [selectedClass, setSelectedClass] = useState('cls-001');
  const [roster, setRoster] = useState<AttendanceRecord[]>(SAMPLE_ATTENDANCE_ROSTER);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Role permissions: Teacher, Head Teacher, Coaching Director, Assistant Head Teacher, Authorized Staff can record
  const canRecord = [
    'HEAD_TEACHER',
    'COACHING_DIRECTOR',
    'ASSISTANT_HEAD_TEACHER',
    'TEACHER',
    'AUTHORIZED_STAFF',
  ].includes(currentRole);
  const isStudent = currentRole === 'STUDENT';

  // Stats calculation
  const totalStudents = roster.length;
  const presentCount = roster.filter((r) => r.status === 'PRESENT').length;
  const absentCount = roster.filter((r) => r.status === 'ABSENT').length;
  const lateCount = roster.filter((r) => r.status === 'LATE').length;
  const leaveCount = roster.filter((r) => r.status === 'LEAVE').length;
  const attendanceRate = totalStudents > 0 ? Math.round((presentCount / totalStudents) * 100) : 0;

  const handleStatusChange = (id: string, newStatus: AttendanceRecord['status']) => {
    if (!canRecord) return;
    setRoster((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item)),
    );
    setIsDirty(true);
    setIsSubmitted(false);
  };

  const handleRemarksChange = (id: string, remarks: string) => {
    if (!canRecord) return;
    setRoster((prev) => prev.map((item) => (item.id === id ? { ...item, remarks } : item)));
    setIsDirty(true);
  };

  const handleMarkAllPresent = () => {
    if (!canRecord) return;
    setRoster((prev) => prev.map((item) => ({ ...item, status: 'PRESENT' })));
    setIsDirty(true);
    setIsSubmitted(false);
  };

  const handleConfirmSubmit = () => {
    setIsConfirmOpen(false);
    setIsSubmitted(true);
    setIsDirty(false);
  };

  return (
    <div className="space-y-6">
      {/* Student View Read-Only Notice */}
      {isStudent && (
        <div
          role="region"
          aria-label={isBn ? 'শিক্ষার্থী উপস্থিতি ভিউ' : 'Student Attendance View'}
          className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/80 p-4 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
        >
          <Users className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
          <div>
            <h4 className="font-bold text-blue-950 dark:text-blue-200">
              {isBn
                ? 'শিক্ষার্থী উপস্থিতি ভিউ (শুধুমাত্র পাঠযোগ্য)'
                : 'Student Attendance View (Read-Only)'}
            </h4>
            <p className="mt-0.5 text-blue-800 dark:text-blue-400">
              {isBn
                ? 'শিক্ষার্থীদের উপস্থিতি রেকর্ড পরিবর্তন বা জমা দেওয়ার অনুমতি নেই। শুধুমাত্র প্রদর্শিত তালিকা পর্যবেক্ষণযোগ্য।'
                : 'Students do not have permission to modify or submit attendance records.'}
            </p>
          </div>
        </div>
      )}

      {/* Submission Confirmation Banner */}
      {isSubmitted && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h4 className="font-bold text-emerald-950 dark:text-emerald-200">
                {isBn
                  ? 'উপস্থিতি সফলভাবে সংরক্ষণ ও জমা হয়েছে!'
                  : 'Daily Attendance Submitted Successfully!'}
              </h4>
              <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-400">
                {isBn
                  ? `${date} তারিখের ১০ম শ্রেণির উপস্থিতি রেকর্ড সংরক্ষিত হয়েছে। অনুপস্থিত ${absentCount} জন শিক্ষার্থীর অভিভাবকদের স্বয়ংক্রিয় এসএমএস অ্যালার্ট কিউতে পাঠানো হয়েছে।`
                  : `Class 10 attendance for ${date} recorded. SMS alerts queued for ${absentCount} absent students.`}
              </p>
            </div>
          </div>
          <Badge variant="success" className="shrink-0 text-xs">
            {isBn ? 'যাচাইকৃত' : 'Confirmed'}
          </Badge>
        </div>
      )}

      {/* Date & Class Controls */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isBn ? 'তারিখ নির্বাচন:' : 'Select Date:'}
                </label>
                <div className="relative">
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setIsSubmitted(false);
                    }}
                    className="h-10 text-sm"
                    aria-label={isBn ? 'উপস্থিতির তারিখ' : 'Attendance Date'}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isBn ? 'শ্রেণি / শাখা:' : 'Class / Section:'}
                </label>
                <div className="w-52">
                  <Select
                    value={selectedClass}
                    onChange={(e) => {
                      setSelectedClass(e.target.value);
                      setIsSubmitted(false);
                    }}
                    aria-label={isBn ? 'শ্রেণি ও শাখা নির্বাচন' : 'Select Class & Section'}
                    options={[
                      { value: 'cls-001', label: isBn ? '১০ম শ্রেণি (ক শাখা)' : 'Class 10 (Sec A)' },
                      { value: 'cls-002', label: isBn ? '৯ম শ্রেণি (ক শাখা)' : 'Class 9 (Sec A)' },
                      { value: 'cls-003', label: isBn ? '৮ম শ্রেণি (ক শাখা)' : 'Class 8 (Sec A)' },
                    ]}
                  />
                </div>
              </div>
            </div>

            {canRecord && (
              <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-4">
                {isDirty && !isSubmitted && (
                  <Badge variant="warning" className="gap-1 text-xs">
                    <Clock className="h-3 w-3" />
                    <span>{isBn ? 'অসংরক্ষিত পরিবর্তন বিদ্যমান' : 'Unsaved Changes'}</span>
                  </Badge>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleMarkAllPresent}
                  className="h-9 gap-1.5 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{isBn ? 'সকলকে উপস্থিত চিহ্নিত করুন' : 'Mark All Present'}</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsConfirmOpen(true)}
                  className="h-9 gap-1.5 text-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isBn ? 'উপস্থিতি জমা দিন' : 'Submit Attendance'}</span>
                </Button>
              </div>
            )}
          </div>

          {/* Approved Leave SMS Suppression Indicator */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
            <FileCheck className="h-4 w-4 shrink-0 text-blue-600" />
            <span>
              {isBn
                ? 'অনুমোদিত ছুটির (LEAVE) ক্ষেত্রে অভিভাবক অনুপস্থিতি এসএমএস স্বয়ংক্রিয়ভাবে স্থগিত থাকে (D04 / DEC-09)।'
                : 'Approved leave suppresses automated guardian absence SMS alerts (D04 / DEC-09).'}
            </span>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-5 dark:border-slate-800">
            <div className="rounded-lg bg-slate-50 p-2.5 text-center dark:bg-slate-800/60">
              <span className="block text-[11px] text-slate-500">
                {isBn ? 'মোট শিক্ষার্থী' : 'Total'}
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                {totalStudents}
              </span>
            </div>

            <div className="rounded-lg bg-emerald-50/80 p-2.5 text-center dark:bg-emerald-950/40">
              <span className="block text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {isBn ? 'উপস্থিত' : 'Present'}
              </span>
              <span className="text-base font-bold text-emerald-800 dark:text-emerald-300">
                {presentCount} ({attendanceRate}%)
              </span>
            </div>

            <div className="rounded-lg bg-rose-50/80 p-2.5 text-center dark:bg-rose-950/40">
              <span className="block text-[11px] font-medium text-rose-700 dark:text-rose-400">
                {isBn ? 'অনুপস্থিত' : 'Absent'}
              </span>
              <span className="text-base font-bold text-rose-800 dark:text-rose-300">
                {absentCount}
              </span>
            </div>

            <div className="rounded-lg bg-amber-50/80 p-2.5 text-center dark:bg-amber-950/40">
              <span className="block text-[11px] font-medium text-amber-700 dark:text-amber-400">
                {isBn ? 'বিলম্ব' : 'Late'}
              </span>
              <span className="text-base font-bold text-amber-800 dark:text-amber-300">
                {lateCount}
              </span>
            </div>

            <div className="col-span-2 rounded-lg bg-blue-50/80 p-2.5 text-center sm:col-span-1 dark:bg-blue-950/40">
              <span className="block text-[11px] font-medium text-blue-700 dark:text-blue-400">
                {isBn ? 'ছুটি' : 'Leave'}
              </span>
              <span className="text-base font-bold text-blue-800 dark:text-blue-300">
                {leaveCount}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Attendance Roster Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th scope="col" className="w-16 px-4 py-3.5">
                  {isBn ? 'রোল' : 'Roll'}
                </th>
                <th scope="col" className="px-4 py-3.5">
                  {isBn ? 'শিক্ষার্থীর নাম ও আইডি' : 'Student Name & ID'}
                </th>
                <th scope="col" className="px-4 py-3.5 text-center">
                  {isBn ? 'দৈনিক উপস্থিতি স্ট্যাটাস' : 'Attendance Status'}
                </th>
                <th scope="col" className="px-4 py-3.5">
                  {isBn ? 'মন্তব্য ও নোটিশ' : 'Remarks / Note'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {roster.map((record) => (
                <tr
                  key={record.id}
                  className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-slate-100">
                    #{record.rollNumber}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {isBn ? record.studentNameBn : record.studentNameEn}
                    </div>
                    <div className="font-mono text-xs text-slate-500">
                      {record.studentId} • {record.guardianPhone}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div
                      role="radiogroup"
                      aria-label={`${record.studentNameBn}-এর উপস্থিতি`}
                      className="flex items-center justify-center gap-1.5"
                    >
                      <button
                        type="button"
                        role="radio"
                        disabled={!canRecord}
                        aria-checked={record.status === 'PRESENT'}
                        onClick={() => handleStatusChange(record.id, 'PRESENT')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                          !canRecord ? 'cursor-not-allowed opacity-80' : ''
                        } ${
                          record.status === 'PRESENT'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {isBn ? 'উপস্থিত' : 'Present'}
                      </button>

                      <button
                        type="button"
                        role="radio"
                        disabled={!canRecord}
                        aria-checked={record.status === 'ABSENT'}
                        onClick={() => handleStatusChange(record.id, 'ABSENT')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                          !canRecord ? 'cursor-not-allowed opacity-80' : ''
                        } ${
                          record.status === 'ABSENT'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {isBn ? 'অনুপস্থিত' : 'Absent'}
                      </button>

                      <button
                        type="button"
                        role="radio"
                        disabled={!canRecord}
                        aria-checked={record.status === 'LATE'}
                        onClick={() => handleStatusChange(record.id, 'LATE')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                          !canRecord ? 'cursor-not-allowed opacity-80' : ''
                        } ${
                          record.status === 'LATE'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {isBn ? 'বিলম্ব' : 'Late'}
                      </button>

                      <button
                        type="button"
                        role="radio"
                        disabled={!canRecord}
                        aria-checked={record.status === 'LEAVE'}
                        onClick={() => handleStatusChange(record.id, 'LEAVE')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                          !canRecord ? 'cursor-not-allowed opacity-80' : ''
                        } ${
                          record.status === 'LEAVE'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {isBn ? 'ছুটি' : 'Leave'}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <Input
                      disabled={!canRecord}
                      value={record.remarks || ''}
                      onChange={(e) => handleRemarksChange(record.id, e.target.value)}
                      placeholder={
                        !canRecord
                          ? isBn
                            ? 'মন্তব্য প্রযোজ্য নয়'
                            : 'Remarks read-only'
                          : record.status === 'ABSENT'
                            ? isBn
                              ? 'অনুপস্থিতির কারণ (যদি থাকে)...'
                              : 'Reason for absence...'
                            : record.status === 'LATE'
                              ? isBn
                                ? 'বিলম্বে আসার কারণ...'
                                : 'Reason for late arrival...'
                              : isBn
                                ? 'মন্তব্য লিখুন...'
                                : 'Optional remarks...'
                      }
                      className="h-8 max-w-xs text-xs"
                      aria-label={`${record.studentNameBn}-এর মন্তব্য`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Dialog for Submission */}
      <ConfirmationDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        onConfirm={handleConfirmSubmit}
        title={isBn ? 'উপস্থিতি রেকর্ড নিশ্চিতকরণ' : 'Confirm Attendance Submission'}
        description={
          isBn
            ? `তারিখ: ${date} • ১০ম শ্রেণি (ক শাখা)। সর্বমোট ${totalStudents} জন শিক্ষার্থীর মধ্যে ${presentCount} জন উপস্থিত, ${absentCount} জন অনুপস্থিত এবং ${lateCount} জন বিলম্বিত। অনুপস্থিত ${absentCount} জন শিক্ষার্থীর অভিভাবকদের স্বয়ংক্রিয় এসএমএস অ্যালার্ট কিউতে পাঠানো হবে। নিশ্চিত করতে চান?`
            : `Date: ${date} • Class 10 (Sec A). Total: ${totalStudents}, Present: ${presentCount}, Absent: ${absentCount}, Late: ${lateCount}. SMS alerts will be queued for ${absentCount} absent students. Confirm submission?`
        }
        confirmLabel={isBn ? 'জমা দিন' : 'Submit'}
        cancelLabel={isBn ? 'ফিরে যান' : 'Cancel'}
        variant="primary"
      />
    </div>
  );
}
