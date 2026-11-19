'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { reportService } from '@/lib/api/report-service';
import { academicService } from '@/lib/api/academic-service';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  MonthlyAttendanceReportResponse,
  ReportSummaryResponse,
} from '@/lib/api/types';
import { formatNumber } from '@/lib/i18n/formatters';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  BarChart2,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Download,
  Loader2,
  TrendingUp,
} from 'lucide-react';

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function csvEscape(value: string | number): string {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function ReportsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [yearFilter, setYearFilter] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [month, setMonth] = useState(currentMonth());
  const [summary, setSummary] = useState<ReportSummaryResponse | null>(null);
  const [monthly, setMonthly] = useState<MonthlyAttendanceReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadBasics() {
      const [yearsResult, classesResult] = await Promise.allSettled([
        academicService.getAcademicYears(),
        academicService.getClasses({ is_active: true }),
      ]);
      if (ignore) return;
      if (yearsResult.status === 'fulfilled') {
        setYears(yearsResult.value);
        const active = yearsResult.value.find((year) => year.is_active) ?? yearsResult.value[0];
        if (active) setYearFilter(active.id);
      }
      if (classesResult.status === 'fulfilled') setClasses(classesResult.value);
    }
    loadBasics();
    return () => {
      ignore = true;
    };
  }, []);

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    const params = {
      academic_year_id: yearFilter || undefined,
      class_id: classFilter === 'ALL' ? undefined : classFilter,
    };
    const results = await Promise.allSettled([
      reportService.getSummary(params),
      reportService.getMonthlyAttendance({
        month,
        class_id: classFilter === 'ALL' ? undefined : classFilter,
      }),
    ]);
    const [summaryResult, monthlyResult] = results;
    if (summaryResult.status === 'fulfilled') setSummary(summaryResult.value);
    if (monthlyResult.status === 'fulfilled') setMonthly(monthlyResult.value);
    const failure = results.find((result) => result.status === 'rejected');
    if (failure && failure.status === 'rejected') {
      setErrorMessage(
        failure.reason instanceof Error ? failure.reason.message : 'Failed to load reports',
      );
    } else {
      setErrorMessage(null);
    }
    setIsLoading(false);
  }, [classFilter, month, yearFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (yearFilter) void loadReports();
  }, [loadReports, yearFilter]);

  const coverageAverage = useMemo(() => {
    const rows = summary?.results.coverage ?? [];
    if (!rows.length) return 0;
    return rows.reduce((total, row) => total + row.coverage_percentage, 0) / rows.length;
  }, [summary]);

  const exportCsv = () => {
    if (!monthly) return;
    const header = [
      'student_id',
      'student_name',
      'class',
      'month',
      'recorded_periods',
      'present',
      'absent',
      'approved_leave',
      'attendance_percentage',
    ];
    const lines = [
      header.join(','),
      ...monthly.results.map((row) =>
        [
          row.student_id,
          row.student_name,
          row.class_name,
          row.month,
          row.recorded_periods,
          row.present,
          row.absent,
          row.approved_leave,
          row.attendance_percentage,
        ]
          .map(csvEscape)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `attendance-${month}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setToastMessage(
      isBn ? 'মাসিক উপস্থিতি রিপোর্ট CSV ডাউনলোড হয়েছে।' : 'Monthly attendance CSV downloaded.',
    );
    setTimeout(() => setToastMessage(null), 5000);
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

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'শিক্ষাবর্ষ' : 'Academic year'}
              </label>
              <Select
                aria-label={isBn ? 'শিক্ষাবর্ষ' : 'Academic year'}
                value={yearFilter}
                onChange={(event) => setYearFilter(event.target.value)}
                options={years.map((year) => ({ value: year.id, label: year.name }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'শ্রেণি' : 'Class'}
              </label>
              <Select
                aria-label={isBn ? 'শ্রেণি' : 'Class'}
                value={classFilter}
                onChange={(event) => setClassFilter(event.target.value)}
                options={[
                  { value: 'ALL', label: isBn ? 'সকল শ্রেণি' : 'All classes' },
                  ...classes.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'রিপোর্ট মাস' : 'Report month'}
              </label>
              <Input
                type="month"
                aria-label={isBn ? 'রিপোর্ট মাস' : 'Report month'}
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              />
            </div>
          </div>
          <Button
            variant="primary"
            className="h-10 gap-1.5"
            onClick={exportCsv}
            disabled={!monthly}
          >
            <Download className="h-4 w-4" />
            <span>{isBn ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
          </Button>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'রিপোর্ট লোড হচ্ছে...' : 'Loading reports...'}</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-5">
                <p className="text-xs text-slate-500">
                  {isBn ? 'বার্ষিক উপস্থিতি হার' : 'Attendance rate'}
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  {formatNumber(summary?.attendance.attendance_percentage ?? 0, isBn ? 'bn' : 'en')}
                  %
                </p>
                <p className="text-[11px] text-slate-400">
                  {isBn
                    ? `উপস্থিত ${summary?.attendance.present ?? 0} • অনুপস্থিত ${summary?.attendance.absent ?? 0} • ছুটি ${summary?.attendance.approved_leave ?? 0}`
                    : `Present ${summary?.attendance.present ?? 0} • Absent ${summary?.attendance.absent ?? 0} • Leave ${summary?.attendance.approved_leave ?? 0}`}
                </p>
              </CardContent>
            </Card>
            <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-5">
                <p className="text-xs text-slate-500">
                  {isBn ? 'গড় নম্বর শতাংশ' : 'Average marks percentage'}
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  {summary?.results.average_marks_percentage != null
                    ? `${formatNumber(summary.results.average_marks_percentage, isBn ? 'bn' : 'en')}%`
                    : '—'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {isBn ? 'প্রকাশিত ফলাফল থেকে' : 'From published results only'}
                </p>
              </CardContent>
            </Card>
            <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-5">
                <p className="text-xs text-slate-500">
                  {isBn ? 'নম্বর এন্ট্রি কভারেজ' : 'Marks-entry coverage'}
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  {formatNumber(coverageAverage, isBn ? 'bn' : 'en')}%
                </p>
                <p className="text-[11px] text-slate-400">
                  {summary?.results.coverage.length ?? 0} {isBn ? 'পরীক্ষা' : 'exams'}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                  {isBn ? 'মাসিক উপস্থিতি প্রবণতা' : 'Monthly Attendance Trend'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(summary?.monthly_attendance.length ?? 0) === 0 ? (
                  <p className="text-xs text-slate-400">
                    {isBn ? 'কোনো উপস্থিতি ডেটা নেই' : 'No attendance data'}
                  </p>
                ) : (
                  summary?.monthly_attendance.map((row) => (
                    <div key={row.label} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-300">{row.label}</span>
                        <span className="font-semibold">{row.attendance_percentage}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${row.attendance_percentage}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart2 className="h-4 w-4 text-sky-600" />
                  {isBn ? 'নম্বর এন্ট্রি কভারেজ' : 'Marks-Entry Coverage'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {(summary?.results.coverage.length ?? 0) === 0 ? (
                  <p className="text-xs text-slate-400">{isBn ? 'কোনো পরীক্ষা নেই' : 'No exams'}</p>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {summary?.results.coverage.map((row) => (
                      <div
                        key={row.exam_id}
                        className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {row.title}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {row.coverage_percentage}%
                          </Badge>
                        </div>
                        <p className="text-slate-500">
                          {row.class_name} • {row.subject_name} • {row.status}
                        </p>
                        <p className="text-slate-400">
                          {isBn
                            ? `প্রবেশ ${row.entered} • অনুপস্থিত ${row.absent} • বাকি ${row.not_entered} / ${row.total_students}`
                            : `Entered ${row.entered} • Absent ${row.absent} • Missing ${row.not_entered} / ${row.total_students}`}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-4 w-4 text-emerald-600" />
                {isBn ? 'মাসিক অভিভাবক উপস্থিতি রিপোর্ট' : 'Monthly Guardian Attendance Report'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(monthly?.results.length ?? 0) === 0 ? (
                <EmptyState
                  title={isBn ? 'কোনো শিক্ষার্থী নেই' : 'No students'}
                  description={
                    isBn
                      ? 'নির্বাচিত শ্রেণিতে সক্রিয় শিক্ষার্থী নেই।'
                      : 'No active enrollments for the selected filters.'
                  }
                  icon={<Calendar className="h-6 w-6" />}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500">
                      <tr>
                        <th className="py-2">{isBn ? 'শিক্ষার্থী' : 'Student'}</th>
                        <th className="py-2">{isBn ? 'শ্রেণি' : 'Class'}</th>
                        <th className="py-2">{isBn ? 'পিরিয়ড' : 'Periods'}</th>
                        <th className="py-2">{isBn ? 'উপস্থিত' : 'Present'}</th>
                        <th className="py-2">{isBn ? 'অনুপস্থিত' : 'Absent'}</th>
                        <th className="py-2">{isBn ? 'ছুটি' : 'Leave'}</th>
                        <th className="py-2">{isBn ? 'শতাংশ' : '%'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {monthly?.results.map((row) => (
                        <tr key={`${row.student_profile_id}-${row.month}`}>
                          <td className="py-2">
                            {row.student_name}
                            <span className="ml-1 text-slate-400">{row.student_id}</span>
                          </td>
                          <td className="py-2">{row.class_name}</td>
                          <td className="py-2">{row.recorded_periods}</td>
                          <td className="py-2">{row.present}</td>
                          <td className="py-2">{row.absent}</td>
                          <td className="py-2">{row.approved_leave}</td>
                          <td className="py-2 font-semibold">{row.attendance_percentage}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
