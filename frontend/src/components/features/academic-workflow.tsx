'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { StatusIndicator } from '@/components/ui/status-indicator';
import { Tabs } from '@/components/ui/tabs';
import {
  Calendar,
  CheckCircle2,
  Plus,
  AlertTriangle,
  Sun,
  ShieldCheck,
  CalendarDays,
} from 'lucide-react';

interface AcademicYearItem {
  id: string;
  nameBn: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  studentCount: number;
}

interface HolidayItem {
  id: string;
  titleBn: string;
  titleEn: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  category: 'NATIONAL' | 'RELIGIOUS' | 'INSTITUTIONAL';
  descriptionBn: string;
}

const INITIAL_YEARS: AcademicYearItem[] = [
  {
    id: 'ay-2026',
    nameBn: '২০২৬ শিক্ষাবর্ষ',
    nameEn: 'Academic Year 2026',
    startDate: '২০২৬-০১-০১',
    endDate: '২০২৬-১২-৩১',
    isActive: true,
    studentCount: 352,
  },
  {
    id: 'ay-2025',
    nameBn: '২০২৫ শিক্ষাবর্ষ',
    nameEn: 'Academic Year 2025',
    startDate: '২০২৫-০১-০১',
    endDate: '২০২৫-১২-৩১',
    isActive: false,
    studentCount: 340,
  },
];

const INITIAL_HOLIDAYS: HolidayItem[] = [
  {
    id: 'hol-01',
    titleBn: 'আন্তর্জাতিক মাতৃভাষা দিবস',
    titleEn: 'International Mother Language Day',
    startDate: '২০২৬-০২-২১',
    endDate: '২০২৬-০২-২১',
    daysCount: 1,
    category: 'NATIONAL',
    descriptionBn: 'জাতীয় শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস উপলক্ষে সরকারি ছুটি।',
  },
  {
    id: 'hol-02',
    titleBn: 'পবিত্র ঈদুল ফিতর ও গ্রীষ্মকালীন অবকাশ',
    titleEn: 'Eid-ul-Fitr & Summer Vacation',
    startDate: '২০২৬-০৩-১৯',
    endDate: '২০২৬-০৩-৩১',
    daysCount: 13,
    category: 'RELIGIOUS',
    descriptionBn: 'ঈদুল ফিতর উপলক্ষে দীর্ঘ অবকাশ ও প্রাতিষ্ঠানিক ছুটি।',
  },
  {
    id: 'hol-03',
    titleBn: 'মহান স্বাধীনতা ও জাতীয় দিবস',
    titleEn: 'Independence & National Day',
    startDate: '২০২৬-০৩-২৬',
    endDate: '২০২৬-০৩-২৬',
    daysCount: 1,
    category: 'NATIONAL',
    descriptionBn: 'স্বাধীনতার সুবর্ণ জয়ন্তী উপলক্ষে সরকারি ছুটি।',
  },
  {
    id: 'hol-04',
    titleBn: 'বাংলা নববর্ষ (পহেলা বৈশাখ)',
    titleEn: 'Pohela Boishakh (Bengali New Year)',
    startDate: '২০২৬-০৪-১৪',
    endDate: '২০২৬-০৪-১৪',
    daysCount: 1,
    category: 'NATIONAL',
    descriptionBn: 'নববর্ষ উদযাপন উপলক্ষে শিক্ষাপ্রতিষ্ঠানে বিশেষ অনুষ্ঠান ও ছুটি।',
  },
];

export function AcademicWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [activeTab, setActiveTab] = useState<'YEARS' | 'HOLIDAYS'>('YEARS');
  const [years, setYears] = useState<AcademicYearItem[]>(INITIAL_YEARS);
  const [holidays, setHolidays] = useState<HolidayItem[]>(INITIAL_HOLIDAYS);

  const [isAddYearOpen, setIsAddYearOpen] = useState(false);
  const [isAddHolidayOpen, setIsAddHolidayOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form states
  const [yearForm, setYearForm] = useState({
    nameBn: '',
    nameEn: '',
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    setAsActive: false,
  });

  const [holidayForm, setHolidayForm] = useState({
    titleBn: '',
    titleEn: '',
    startDate: '2026-05-01',
    endDate: '2026-05-01',
    category: 'NATIONAL' as HolidayItem['category'],
    descriptionBn: '',
  });

  const canManage = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR'].includes(
    currentRole,
  );

  const handleSetActiveYear = (id: string) => {
    setYears((prev) =>
      prev.map((y) => ({
        ...y,
        isActive: y.id === id,
      })),
    );
    const target = years.find((y) => y.id === id);
    setSuccessMessage(
      isBn
        ? `D29 নীতি অনুসারে "${target?.nameBn}"-কে সক্রিয় শিক্ষাবর্ষ নির্ধারণ করা হয়েছে (অন্যান্য শিক্ষাবর্ষ আর্কাইভড)।`
        : `Per D29 single active year policy, "${target?.nameEn}" set as active.`,
    );
    setTimeout(() => setSuccessMessage(null), 6000);
  };

  const handleAddYear = (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearForm.nameBn.trim()) return;

    const newYear: AcademicYearItem = {
      id: `ay-${Date.now()}`,
      nameBn: yearForm.nameBn.trim(),
      nameEn: yearForm.nameEn.trim() || yearForm.nameBn.trim(),
      startDate: yearForm.startDate,
      endDate: yearForm.endDate,
      isActive: yearForm.setAsActive,
      studentCount: 0,
    };

    setYears((prev) => {
      if (newYear.isActive) {
        return [newYear, ...prev.map((y) => ({ ...y, isActive: false }))];
      }
      return [newYear, ...prev];
    });

    setIsAddYearOpen(false);
    setSuccessMessage(
      isBn
        ? `শিক্ষাবর্ষ "${newYear.nameBn}" সফলভাবে তৈরি হয়েছে।`
        : `Academic year "${newYear.nameEn}" created successfully.`,
    );
    setYearForm({
      nameBn: '',
      nameEn: '',
      startDate: '2027-01-01',
      endDate: '2027-12-31',
      setAsActive: false,
    });
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayForm.titleBn.trim()) return;

    const newHoliday: HolidayItem = {
      id: `hol-${Date.now()}`,
      titleBn: holidayForm.titleBn.trim(),
      titleEn: holidayForm.titleEn.trim() || holidayForm.titleBn.trim(),
      startDate: holidayForm.startDate,
      endDate: holidayForm.endDate,
      daysCount: 1,
      category: holidayForm.category,
      descriptionBn: holidayForm.descriptionBn.trim() || 'নির্ধারিত প্রাতিষ্ঠানিক ছুটি।',
    };

    setHolidays((prev) => [newHoliday, ...prev]);
    setIsAddHolidayOpen(false);
    setSuccessMessage(
      isBn
        ? `ছুটি "${newHoliday.titleBn}" ক্যালেন্ডারে যুক্ত হয়েছে।`
        : `Holiday "${newHoliday.titleEn}" added to calendar.`,
    );
    setHolidayForm({
      titleBn: '',
      titleEn: '',
      startDate: '2026-05-01',
      endDate: '2026-05-01',
      category: 'NATIONAL',
      descriptionBn: '',
    });
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  return (
    <div className="space-y-6">
      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Tabs Switcher */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab('YEARS')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'YEARS'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>{isBn ? 'শিক্ষাবর্ষ ব্যবস্থাপনা (D29)' : 'Academic Years (D29)'}</span>
        </button>

        <button
          onClick={() => setActiveTab('HOLIDAYS')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'HOLIDAYS'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          <span>{isBn ? 'ছুটির তালিকা ও ক্যালেন্ডার' : 'Holiday Calendar'}</span>
        </button>
      </div>

      {activeTab === 'YEARS' ? (
        <div className="space-y-6">
          {/* D29 Architecture Callout */}
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <span className="font-bold">
                {isBn
                  ? 'একক সক্রিয় শিক্ষাবর্ষ স্থাপত্য নীতি (ADR D29):'
                  : 'Single Active Academic Year Policy (ADR D29):'}
              </span>
              <p className="mt-1">
                {isBn
                  ? 'প্রতিটি প্রতিষ্ঠানে একই সময়ে শুধুমাত্র একটি শিক্ষাবর্ষ সক্রিয় থাকতে পারে। কোনো শিক্ষাবর্ষকে সক্রিয় করলে পূর্ববর্তী সক্রিয় শিক্ষাবর্ষটি স্বয়ংক্রিয়ভাবে নিষ্ক্রিয় হয়ে যায়। রোল নম্বর ও ভর্তি ইতিহাস বছরভিত্তিক সংরক্ষিত থাকে।'
                  : 'Exactly one academic year can be active per institution at a time. Activating a year automatically deactivates previous years. Student roll numbers and history remain year-scoped.'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {isBn ? 'নিবন্ধিত শিক্ষাবর্ষসমূহ' : 'Registered Academic Years'}
            </h3>
            {canManage && (
              <Button
                variant="primary"
                size="sm"
                className="gap-1.5"
                onClick={() => setIsAddYearOpen(true)}
              >
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'নতুন শিক্ষাবর্ষ' : 'Add Academic Year'}</span>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {years.map((year) => (
              <Card
                key={year.id}
                className={`border bg-white shadow-xs transition-colors dark:bg-slate-900 ${
                  year.isActive
                    ? 'border-emerald-500 ring-2 ring-emerald-500/20 dark:border-emerald-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {isBn ? year.nameBn : year.nameEn}
                    </CardTitle>
                    <StatusIndicator
                      status={year.isActive ? 'active' : 'inactive'}
                      label={
                        year.isActive
                          ? isBn
                            ? 'সক্রিয় শিক্ষাবর্ষ'
                            : 'Active Year'
                          : isBn
                            ? 'আর্কাইভড'
                            : 'Archived'
                      }
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>{isBn ? 'সময়কাল:' : 'Duration:'}</span>
                    <span className="font-medium">
                      {year.startDate} থেকে {year.endDate}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>{isBn ? 'মোট শিক্ষার্থী:' : 'Enrolled Students:'}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {year.studentCount} {isBn ? 'জন' : ''}
                    </span>
                  </div>

                  {canManage && !year.isActive && (
                    <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs"
                        onClick={() => handleSetActiveYear(year.id)}
                      >
                        {isBn ? 'এই বছরটি সক্রিয় করুন' : 'Set as Active Year'}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {isBn ? '২০২৬ শিক্ষাবর্ষের ছুটির ক্যালেন্ডার' : 'Holiday Calendar 2026'}
            </h3>
            {canManage && (
              <Button
                variant="primary"
                size="sm"
                className="gap-1.5"
                onClick={() => setIsAddHolidayOpen(true)}
              >
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'ছুটি যুক্ত করুন' : 'Add Holiday'}</span>
              </Button>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3.5">{isBn ? 'ছুটির নাম' : 'Holiday Title'}</th>
                  <th className="px-4 py-3.5">{isBn ? 'সময়কাল' : 'Date Range'}</th>
                  <th className="px-4 py-3.5">{isBn ? 'দিন সংখ্যা' : 'Days'}</th>
                  <th className="px-4 py-3.5">{isBn ? 'ধরন' : 'Category'}</th>
                  <th className="px-4 py-3.5">{isBn ? 'বিবরণ' : 'Description'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {holidays.map((h) => (
                  <tr
                    key={h.id}
                    className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
                      {isBn ? h.titleBn : h.titleEn}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {h.startDate} {h.startDate !== h.endDate && `থেকে ${h.endDate}`}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <Badge variant="outline" className="text-xs">
                        {h.daysCount} {isBn ? 'দিন' : 'days'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <Badge
                        variant={h.category === 'NATIONAL' ? 'primary' : 'success'}
                        className="text-[11px]"
                      >
                        {h.category === 'NATIONAL'
                          ? isBn
                            ? 'জাতীয় দিবস'
                            : 'National'
                          : isBn
                            ? 'ধর্মীয় ছুটি'
                            : 'Religious'}
                      </Badge>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-500">
                      {h.descriptionBn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Year Modal */}
      <Dialog open={isAddYearOpen} onOpenChange={setIsAddYearOpen}>
        <DialogContent onClose={() => setIsAddYearOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন শিক্ষাবর্ষ যুক্ত করুন' : 'Add Academic Year'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'নতুন শিক্ষাবর্ষের নাম ও সময়সীমা নির্ধারণ করুন।'
                : 'Configure academic year timeline.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddYear} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'শিক্ষাবর্ষের নাম (বাংলায়) *' : 'Academic Year Name *'}
              </label>
              <Input
                value={yearForm.nameBn}
                onChange={(e) => setYearForm((prev) => ({ ...prev, nameBn: e.target.value }))}
                placeholder="যেমন: ২০২৭ শিক্ষাবর্ষ"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শুরুর তারিখ *' : 'Start Date *'}
                </label>
                <Input
                  type="date"
                  value={yearForm.startDate}
                  onChange={(e) => setYearForm((prev) => ({ ...prev, startDate: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শেষের তারিখ *' : 'End Date *'}
                </label>
                <Input
                  type="date"
                  value={yearForm.endDate}
                  onChange={(e) => setYearForm((prev) => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddYearOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'সংরক্ষণ করুন' : 'Save Academic Year'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Holiday Modal */}
      <Dialog open={isAddHolidayOpen} onOpenChange={setIsAddHolidayOpen}>
        <DialogContent onClose={() => setIsAddHolidayOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন ছুটি যুক্ত করুন' : 'Add Holiday to Calendar'}</DialogTitle>
            <DialogDescription>
              {isBn ? 'ছুটির বিবরণ ও সময় নির্ধারণ করুন।' : 'Set holiday details and date.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddHoliday} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'ছুটির নাম *' : 'Holiday Name *'}
              </label>
              <Input
                value={holidayForm.titleBn}
                onChange={(e) => setHolidayForm((prev) => ({ ...prev, titleBn: e.target.value }))}
                placeholder="যেমন: মে দিবস"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শুরুর তারিখ *' : 'Start Date *'}
                </label>
                <Input
                  type="date"
                  value={holidayForm.startDate}
                  onChange={(e) =>
                    setHolidayForm((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শেষের তারিখ *' : 'End Date *'}
                </label>
                <Input
                  type="date"
                  value={holidayForm.endDate}
                  onChange={(e) => setHolidayForm((prev) => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'সংক্ষিপ্ত বিবরণ' : 'Description'}
              </label>
              <Input
                value={holidayForm.descriptionBn}
                onChange={(e) =>
                  setHolidayForm((prev) => ({ ...prev, descriptionBn: e.target.value }))
                }
                placeholder="যেমন: মহান মে দিবস উপলক্ষে সরকারি ছুটি"
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddHolidayOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'ছুটি সংরক্ষণ করুন' : 'Add Holiday'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
