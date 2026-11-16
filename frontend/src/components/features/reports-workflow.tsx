'use client';

import React, { useState } from 'react';
import { SAMPLE_REPORTS_DATA } from '@/fixtures/sample-features';
import { useI18n } from '@/lib/i18n/context';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  BarChart2,
  TrendingUp,
  Download,
  Calendar,
  CheckCircle2,
  Users,
  Award,
  Sparkles,
} from 'lucide-react';

export function ReportsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  const [academicYear, setAcademicYear] = useState('2026');
  const [term, setTerm] = useState('TERM_1');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { monthlyAttendance, gradeDistribution } = SAMPLE_REPORTS_DATA;

  const handleExport = (format: string) => {
    setToastMessage(
      isBn
        ? `২০২৬ শিক্ষাবর্ষের প্রাতিষ্ঠানিক মূল্যায়ন রিপোর্ট (${format}) সফলভাবে প্রস্তুত ও ডাউনলোড হয়েছে।`
        : `Report (${format}) generated and downloaded successfully.`,
    );
    setTimeout(() => setToastMessage(null), 5000);
  };

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Filter & Export Bar */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-44">
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'শিক্ষাবর্ষ:' : 'Academic Year:'}
              </label>
              <Select
                value={academicYear}
                aria-label={isBn ? 'শিক্ষাবর্ষ নির্বাচন' : 'Select Academic Year'}
                onChange={(e) => setAcademicYear(e.target.value)}
                options={[
                  { value: '2026', label: isBn ? '২০২৬ শিক্ষাবর্ষ' : 'Year 2026' },
                  { value: '2025', label: isBn ? '২০২৫ শিক্ষাবর্ষ' : 'Year 2025' },
                ]}
              />
            </div>

            <div className="w-44">
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'পরীক্ষা টার্ম:' : 'Term / Exam:'}
              </label>
              <Select
                value={term}
                aria-label={isBn ? 'পরীক্ষা টার্ম নির্বাচন' : 'Select Exam Term'}
                onChange={(e) => setTerm(e.target.value)}
                options={[
                  { value: 'TERM_1', label: isBn ? '১ম সাময়িক মূল্যায়ন' : '1st Term Evaluation' },
                  { value: 'TERM_2', label: isBn ? '২য় সাময়িক মূল্যায়ন' : '2nd Term Evaluation' },
                  { value: 'FINAL', label: isBn ? 'বার্ষিক সমাপনী পরীক্ষা' : 'Annual Final Exam' },
                ]}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 sm:pt-4">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 text-xs"
              onClick={() => handleExport('Excel')}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isBn ? 'এক্সেল ডাউনলোড' : 'Excel Export'}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="h-9 gap-1.5 text-xs"
              onClick={() => handleExport('PDF')}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isBn ? 'পিডিএফ রিপোর্ট' : 'PDF Report'}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* High-level KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                {isBn ? 'গড় বার্ষিক উপস্থিতি হার' : 'Annual Average Attendance'}
              </p>
              <h4 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">৯৩.৮%</h4>
              <span className="text-[11px] font-medium text-emerald-600">
                +১.২% {isBn ? 'পূর্ববর্তী বছরের তুলনায় বৃদ্ধি' : 'increase vs last year'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                {isBn ? 'মোট পাস ও কৃতকার্য হার' : 'Overall Pass Rate'}
              </p>
              <h4 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">৯৫.৯%</h4>
              <span className="text-[11px] font-medium text-blue-600">
                {isBn ? 'সর্বমোট ১৭০ পরীক্ষার্থী' : '170 Candidates Total'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                {isBn ? 'সেরা ফলাফলকারী শ্রেণি' : 'Top Performing Grade'}
              </p>
              <h4 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                {isBn ? '১০ম শ্রেণি' : 'Class 10'}
              </h4>
              <span className="text-[11px] font-medium text-purple-600">
                {isBn ? 'A+ অর্জনকারী: ৪২ জন' : '42 Students scored A+'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Attendance & Grade Analytics Visuals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Monthly Attendance Trends */}
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'মাসিক উপস্থিতি প্রবণতা বিশ্লেষণ' : 'Monthly Attendance Trends'}
              </CardTitle>
              <Badge variant="primary" className="text-xs">
                {isBn ? '২০২৬' : '2026'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {monthlyAttendance.map((item) => (
              <div key={item.monthEn} className="space-y-1 text-xs">
                <div className="flex items-center justify-between font-medium">
                  <span className="text-slate-700 dark:text-slate-300">
                    {isBn ? item.monthBn : item.monthEn}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.rate}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${item.rate}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Grade Distribution */}
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'পরীক্ষার গ্রেড ও ফলাফল বিন্যাস' : 'Grade Distribution'}
              </CardTitle>
              <Badge variant="success" className="text-xs">
                {isBn ? '১ম সাময়িক' : '1st Term'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="space-y-3">
              {gradeDistribution.map((item) => (
                <div key={item.grade} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      গ্রেড: {item.grade}
                    </span>
                    <span className="text-slate-500">
                      {item.count} {isBn ? 'জন' : 'students'} ({item.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        item.grade === 'A+'
                          ? 'bg-emerald-600'
                          : item.grade === 'A'
                            ? 'bg-teal-500'
                            : item.grade === 'A-'
                              ? 'bg-blue-500'
                              : 'bg-amber-500'
                      }`}
                      style={{ width: `${item.percentage * 2}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                {isBn
                  ? 'গড় গ্রেড পয়েন্ট (GPA): ৩.৮৪। মোট শিক্ষার্থীর ৬৪.৭% শিক্ষার্থী A বা তার অধিক গ্রেড অর্জন করেছে।'
                  : 'Average GPA: 3.84. 64.7% achieved Grade A or higher.'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
