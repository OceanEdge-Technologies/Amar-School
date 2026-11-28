'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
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
  RefreshCw,
  Archive,
  Trash2,
} from 'lucide-react';

interface AcademicYearItem {
  id: string;
  nameBn: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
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

function countDays(startDate: string, endDate: string): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
}

export function AcademicWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [activeTab, setActiveTab] = useState<'YEARS' | 'HOLIDAYS'>('YEARS');
  const [years, setYears] = useState<AcademicYearItem[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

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

  const fetchLiveData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [liveYears, liveHolidays] = await Promise.all([
        academicService.getAcademicYears(),
        academicService.getHolidays(),
      ]);

      setYears(
        (liveYears ?? []).map((y) => ({
          id: y.id,
          nameBn: y.name,
          nameEn: y.name,
          startDate: y.start_date,
          endDate: y.end_date,
          isActive: y.is_active,
        })),
      );

      setHolidays(
        (liveHolidays ?? []).map((h) => ({
          id: h.id,
          titleBn: h.name || h.title || 'ছুটি',
          titleEn: h.title || h.name || 'Holiday',
          startDate: h.start_date,
          endDate: h.end_date,
          daysCount: countDays(h.start_date, h.end_date),
          category: (h.holiday_type as HolidayItem['category']) || 'NATIONAL',
          descriptionBn: h.description || 'নির্ধারিত প্রাতিষ্ঠানিক ছুটির দিন।',
        })),
      );
    } catch {
      // Graceful fallback to initial fixture data
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        const [liveYears, liveHolidays] = await Promise.all([
          academicService.getAcademicYears(),
          academicService.getHolidays(),
        ]);
        if (!isMounted) return;

        setYears(
          (liveYears ?? []).map((y) => ({
            id: y.id,
            nameBn: y.name,
            nameEn: y.name,
            startDate: y.start_date,
            endDate: y.end_date,
            isActive: y.is_active,
          })),
        );

        setHolidays(
          (liveHolidays ?? []).map((h) => ({
            id: h.id,
            titleBn: h.name || h.title || 'ছুটি',
            titleEn: h.title || h.name || 'Holiday',
            startDate: h.start_date,
            endDate: h.end_date,
            daysCount: countDays(h.start_date, h.end_date),
            category: (h.holiday_type as HolidayItem['category']) || 'NATIONAL',
            descriptionBn: h.description || 'নির্ধারিত প্রাতিষ্ঠানিক ছুটির দিন।',
          })),
        );
      } catch {
        // Fallback
      }
    }

    void initialize();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSetActiveYear = async (id: string) => {
    const target = years.find((y) => y.id === id);
    setYears((prev) =>
      prev.map((y) => ({
        ...y,
        isActive: y.id === id,
      })),
    );
    setSuccessMessage(
      isBn
        ? `D29 নীতি অনুসারে "${target?.nameBn}"-কে সক্রিয় শিক্ষাবর্ষ নির্ধারণ করা হয়েছে (অন্যান্য শিক্ষাবর্ষ আর্কাইভড)।`
        : `Per D29 single active year policy, "${target?.nameEn}" set as active.`,
    );
    setTimeout(() => setSuccessMessage(null), 6000);

    try {
      await academicService.activateAcademicYear(id);
      await fetchLiveData();
    } catch (err) {
      setLoadError(
        isBn
          ? `শিক্ষাবর্ষ সক্রিয় করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not activate the academic year: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
      void fetchLiveData();
    }
  };

  const handleArchiveYear = async (id: string) => {
    setYears((prev) => prev.map((y) => (y.id === id ? { ...y, isActive: false } : y)));
    setSuccessMessage(isBn ? 'শিক্ষাবর্ষ আর্কাইভ করা হয়েছে।' : 'Academic year archived.');
    setTimeout(() => setSuccessMessage(null), 5000);

    try {
      await academicService.archiveAcademicYear(id);
      await fetchLiveData();
    } catch (err) {
      setLoadError(
        isBn
          ? `শিক্ষাবর্ষ আর্কাইভ করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not archive the academic year: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
      void fetchLiveData();
    }
  };

  const handleAddYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearForm.nameBn.trim()) return;

    const newYear: AcademicYearItem = {
      id: `ay-${Date.now()}`,
      nameBn: yearForm.nameBn.trim(),
      nameEn: yearForm.nameEn.trim() || yearForm.nameBn.trim(),
      startDate: yearForm.startDate,
      endDate: yearForm.endDate,
      isActive: yearForm.setAsActive,
    };

    try {
      const created = await academicService.createAcademicYear({
        name: newYear.nameBn,
        start_date: newYear.startDate,
        end_date: newYear.endDate,
        is_active: newYear.isActive,
      });
      const savedYear: AcademicYearItem = {
        ...newYear,
        id: created.id,
        nameBn: created.name,
        nameEn: created.name,
        startDate: created.start_date,
        endDate: created.end_date,
        isActive: created.is_active,
      };
      setYears((prev) => {
        if (savedYear.isActive) {
          return [savedYear, ...prev.map((y) => ({ ...y, isActive: false }))];
        }
        return [savedYear, ...prev];
      });
    } catch (err) {
      setIsAddYearOpen(false);
      setLoadError(
        isBn
          ? `শিক্ষাবর্ষ তৈরি করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not create the academic year: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
      return;
    }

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

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayForm.titleBn.trim()) return;

    const newHoliday: HolidayItem = {
      id: `hol-${Date.now()}`,
      titleBn: holidayForm.titleBn.trim(),
      titleEn: holidayForm.titleEn.trim() || holidayForm.titleBn.trim(),
      startDate: holidayForm.startDate,
      endDate: holidayForm.endDate,
      daysCount: countDays(holidayForm.startDate, holidayForm.endDate),
      category: holidayForm.category,
      descriptionBn: holidayForm.descriptionBn.trim() || 'নির্ধারিত প্রাতিষ্ঠানিক ছুটির দিন।',
    };

    try {
      const created = await academicService.createHoliday({
        name: newHoliday.titleBn,
        start_date: newHoliday.startDate,
        end_date: newHoliday.endDate,
        holiday_type: newHoliday.category,
        description: newHoliday.descriptionBn,
      });
      setHolidays((prev) => [
        {
          ...newHoliday,
          id: created.id,
          titleBn: created.name || newHoliday.titleBn,
          titleEn: created.title || created.name || newHoliday.titleEn,
          startDate: created.start_date,
          endDate: created.end_date,
          daysCount: countDays(created.start_date, created.end_date),
        },
        ...prev,
      ]);
    } catch (err) {
      setIsAddHolidayOpen(false);
      setLoadError(
        isBn
          ? `ছুটি যোগ করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not add the holiday: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
      return;
    }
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

  const handleDeleteHoliday = async (id: string) => {
    setHolidays((prev) => prev.filter((h) => h.id !== id));
    setSuccessMessage(
      isBn ? 'ছুটি ক্যালেন্ডার থেকে অপসারণ করা হয়েছে।' : 'Holiday removed from calendar.',
    );
    setTimeout(() => setSuccessMessage(null), 5000);

    try {
      await academicService.deleteHoliday(id);
      await fetchLiveData();
    } catch (err) {
      setLoadError(
        isBn
          ? `ছুটি মুছে ফেলা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not delete the holiday: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
      void fetchLiveData();
    }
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

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span>{loadError}</span>
          <Button variant="outline" size="sm" onClick={fetchLiveData} className="gap-1">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isBn ? 'পুনরায় চেষ্টা' : 'Retry'}</span>
          </Button>
        </div>
      )}

      {/* Tabs Switcher */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('YEARS')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'YEARS'
              ? 'border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>{isBn ? 'শিক্ষাবর্ষ ব্যবস্থাপনা' : 'Academic Years'}</span>
          <Badge variant="outline" className="ml-1 text-xs">
            {years.length}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('HOLIDAYS')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'HOLIDAYS'
              ? 'border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Sun className="h-4 w-4" />
          <span>{isBn ? 'ছুটির তালিকা ও ক্যালেন্ডার' : 'Holiday Calendar'}</span>
          <Badge variant="outline" className="ml-1 text-xs">
            {holidays.length}
          </Badge>
        </button>
      </div>

      {/* TAB 1: ACADEMIC YEARS */}
      {activeTab === 'YEARS' && (
        <div className="space-y-6">
          {/* Policy Banner (ADR D29) */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-xs text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-sky-700 dark:text-sky-300" />
              <span>
                {isBn
                  ? 'একক সক্রিয় শিক্ষাবর্ষ স্থাপত্য নীতি (ADR D29):'
                  : 'Single Active Year Policy (ADR D29):'}
              </span>
            </div>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              {isBn
                ? 'প্রতিটি প্রতিষ্ঠানে একই সময়ে কেবলমাত্র একটি শিক্ষাবর্ষ "সক্রিয় (Active)" থাকতে পারে। নতুন শিক্ষাবর্ষ সক্রিয় করলে পূর্বের সক্রিয় বছরটি স্বয়ংক্রিয়ভাবে আর্কাইভ বা সমাপ্ত হয়ে যাবে।'
                : 'Each institution may have only ONE active academic year at any given moment. Activating another year will archive previous academic sessions.'}
            </p>
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isBn ? 'নিবন্ধিত শিক্ষাবর্ষের তালিকা' : 'Registered Academic Sessions'}
            </h3>
            {canManage && (
              <Button variant="primary" className="gap-1.5" onClick={() => setIsAddYearOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'নতুন শিক্ষাবর্ষ' : 'Add Academic Year'}</span>
              </Button>
            )}
          </div>

          {isLoading && years.length === 0 ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {years.map((year) => (
                <Card
                  key={year.id}
                  className={`border transition-colors ${
                    year.isActive
                      ? 'border-emerald-300 bg-emerald-50/20 shadow-xs dark:border-emerald-800 dark:bg-emerald-950/10'
                      : 'border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {isBn ? year.nameBn : year.nameEn}
                        </CardTitle>
                        <span className="text-xs text-slate-500">
                          {year.startDate} {isBn ? 'হতে' : 'to'} {year.endDate}
                        </span>
                      </div>
                      <Badge variant={year.isActive ? 'success' : 'default'} className="text-xs">
                        {year.isActive
                          ? isBn
                            ? 'সক্রিয় শিক্ষাবর্ষ'
                            : 'Active Year'
                          : isBn
                            ? 'সমাপ্ত / আর্কাইভড'
                            : 'Archived'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4">
                    {canManage && (
                      <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                        {!year.isActive ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 border-emerald-600 text-xs text-emerald-700 hover:bg-emerald-50 dark:border-emerald-400 dark:text-emerald-300"
                            onClick={() => handleSetActiveYear(year.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>{isBn ? 'এই বছরটি সক্রিয় করুন' : 'Set as Active Year'}</span>
                          </Button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>{isBn ? 'বর্তমানে সক্রিয় সেশন' : 'Currently Active'}</span>
                          </span>
                        )}

                        {!year.isActive && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            onClick={() => handleArchiveYear(year.id)}
                            aria-label={
                              isBn ? `${year.nameBn} আর্কাইভ করুন` : `Archive ${year.nameEn}`
                            }
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
                          </Button>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!isLoading && years.length === 0 && (
            <Card className="border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
              <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
                <Calendar className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {isBn ? 'এখনো কোনো শিক্ষাবর্ষ নেই' : 'No academic year yet'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'প্রথমে একটি শিক্ষাবর্ষ তৈরি করুন এবং সক্রিয় করুন, তারপর শ্রেণি যোগ করুন।'
                    : 'Create your first academic year and set it active before adding classes.'}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: HOLIDAYS */}
      {activeTab === 'HOLIDAYS' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'সরকারি ও প্রাতিষ্ঠানিক ছুটির তালিকা' : 'Annual Holiday Schedule'}
              </h3>
              <p className="text-xs text-slate-500">
                {isBn
                  ? `মোট ছুটির দিন: ${holidays.reduce((acc, h) => acc + h.daysCount, 0)} দিন (${holidays.length}টি উপলক্ষ)`
                  : `Total ${holidays.reduce((acc, h) => acc + h.daysCount, 0)} Days of Vacation`}
              </p>
            </div>
            {canManage && (
              <Button
                variant="primary"
                className="gap-1.5"
                onClick={() => setIsAddHolidayOpen(true)}
              >
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'নতুন ছুটি যোগ' : 'Add Holiday'}</span>
              </Button>
            )}
          </div>

          <div className="space-y-3">
            {holidays.map((hol) => (
              <Card
                key={hol.id}
                className="border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      <CalendarDays className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {isBn ? hol.titleBn : hol.titleEn}
                        </h4>
                        <Badge
                          variant={
                            hol.category === 'NATIONAL'
                              ? 'primary'
                              : hol.category === 'RELIGIOUS'
                                ? 'success'
                                : 'default'
                          }
                          className="text-[10px]"
                        >
                          {hol.category === 'NATIONAL'
                            ? isBn
                              ? 'জাতীয় দিবস'
                              : 'National'
                            : hol.category === 'RELIGIOUS'
                              ? isBn
                                ? 'ধর্মীয় উৎসব'
                                : 'Religious'
                              : isBn
                                ? 'প্রাতিষ্ঠানিক'
                                : 'Institutional'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {hol.descriptionBn}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-2 text-right sm:border-0 sm:pt-0">
                    <div>
                      <span className="block font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {hol.startDate} {hol.startDate !== hol.endDate ? `— ${hol.endDate}` : ''}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {hol.daysCount} {isBn ? 'দিনের ছুটি' : 'days off'}
                      </span>
                    </div>

                    {canManage && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        onClick={() => handleDeleteHoliday(hol.id)}
                        aria-label={isBn ? `${hol.titleBn} মুছে ফেলুন` : `Delete ${hol.titleEn}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {!isLoading && holidays.length === 0 && (
            <Card className="border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
              <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
                <CalendarDays className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {isBn ? 'কোনো ছুটি যোগ করা হয়নি' : 'No holidays added yet'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'আপনার প্রতিষ্ঠানের ছুটির তালিকা যোগ করুন।'
                    : 'Add your institution holidays to build the calendar.'}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Add Academic Year Modal */}
      <Dialog open={isAddYearOpen} onOpenChange={setIsAddYearOpen}>
        <DialogContent onClose={() => setIsAddYearOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন শিক্ষাবর্ষ যুক্ত করুন' : 'Add Academic Year'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'শিক্ষাবর্ষের নাম এবং শুরু ও সমাপ্তির তারিখ নির্ধারণ করুন।'
                : 'Configure name and date span for the new academic year.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddYear} className="space-y-4 pt-2">
            <div>
              <label
                htmlFor="year-name-bn"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'শিক্ষাবর্ষের নাম (বাংলায়) *' : 'Year Name (Bangla) *'}
              </label>
              <Input
                id="year-name-bn"
                value={yearForm.nameBn}
                onChange={(e) => setYearForm((prev) => ({ ...prev, nameBn: e.target.value }))}
                placeholder="যেমন: ২০২৭ শিক্ষাবর্ষ"
                required
              />
            </div>

            <div>
              <label
                htmlFor="year-name-en"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'শিক্ষাবর্ষের নাম (ইংরেজিতে)' : 'Year Name (English)'}
              </label>
              <Input
                id="year-name-en"
                value={yearForm.nameEn}
                onChange={(e) => setYearForm((prev) => ({ ...prev, nameEn: e.target.value }))}
                placeholder="e.g. Academic Year 2027"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="year-start-date"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'শুরুর তারিখ *' : 'Start Date *'}
                </label>
                <Input
                  id="year-start-date"
                  type="date"
                  value={yearForm.startDate}
                  onChange={(e) => setYearForm((prev) => ({ ...prev, startDate: e.target.value }))}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="year-end-date"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'সমাপ্তির তারিখ *' : 'End Date *'}
                </label>
                <Input
                  id="year-end-date"
                  type="date"
                  value={yearForm.endDate}
                  onChange={(e) => setYearForm((prev) => ({ ...prev, endDate: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                id="set-as-active-checkbox"
                type="checkbox"
                checked={yearForm.setAsActive}
                onChange={(e) =>
                  setYearForm((prev) => ({ ...prev, setAsActive: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <label
                htmlFor="set-as-active-checkbox"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {isBn
                  ? 'তৈরির সাথে সাথেই সক্রিয় বছর হিসেবে নির্ধারণ করুন (D29)'
                  : 'Set as active academic year immediately (D29)'}
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddYearOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'সংরক্ষণ করুন' : 'Save Year'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Holiday Modal */}
      <Dialog open={isAddHolidayOpen} onOpenChange={setIsAddHolidayOpen}>
        <DialogContent onClose={() => setIsAddHolidayOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন ছুটি তালিকাভুক্ত করুন' : 'Add Holiday'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'ক্যালেন্ডারে সরকারি বা প্রাতিষ্ঠানিক ছুটির তথ্য যুক্ত করুন।'
                : 'Register a holiday in the academic calendar.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddHoliday} className="space-y-4 pt-2">
            <div>
              <label
                htmlFor="holiday-title-bn"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'ছুটির নাম বা উপলক্ষ *' : 'Holiday Title *'}
              </label>
              <Input
                id="holiday-title-bn"
                value={holidayForm.titleBn}
                onChange={(e) => setHolidayForm((prev) => ({ ...prev, titleBn: e.target.value }))}
                placeholder="যেমন: বুদ্ধ পূর্ণিমা"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="holiday-start-date"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'শুরুর তারিখ *' : 'Start Date *'}
                </label>
                <Input
                  id="holiday-start-date"
                  type="date"
                  value={holidayForm.startDate}
                  onChange={(e) =>
                    setHolidayForm((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="holiday-end-date"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'সমাপ্তির তারিখ *' : 'End Date *'}
                </label>
                <Input
                  id="holiday-end-date"
                  type="date"
                  value={holidayForm.endDate}
                  onChange={(e) => setHolidayForm((prev) => ({ ...prev, endDate: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="holiday-category-select"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'ছুটির ধরন *' : 'Holiday Category *'}
              </label>
              <Select
                id="holiday-category-select"
                value={holidayForm.category}
                onChange={(e) =>
                  setHolidayForm((prev) => ({
                    ...prev,
                    category: e.target.value as HolidayItem['category'],
                  }))
                }
                options={[
                  { value: 'NATIONAL', label: isBn ? 'জাতীয় দিবস' : 'National' },
                  { value: 'RELIGIOUS', label: isBn ? 'ধর্মীয় উৎসব' : 'Religious' },
                  { value: 'INSTITUTIONAL', label: isBn ? 'প্রাতিষ্ঠানিক ছুটি' : 'Institutional' },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="holiday-desc-bn"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'সংক্ষিপ্ত বিবরণ' : 'Description'}
              </label>
              <Input
                id="holiday-desc-bn"
                value={holidayForm.descriptionBn}
                onChange={(e) =>
                  setHolidayForm((prev) => ({ ...prev, descriptionBn: e.target.value }))
                }
                placeholder="যেমন: ধর্মীয় ভাবগাম্ভীর্যের সাথে উদযাপন"
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddHolidayOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'ছুটি যুক্ত করুন' : 'Add to Calendar'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
