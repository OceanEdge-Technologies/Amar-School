'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { getApiErrorMessage } from '@/lib/api/errors';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  School,
  Plus,
  CheckCircle2,
  Archive,
  RefreshCw,
  Pencil,
  Copy,
  Check,
  Link2,
} from 'lucide-react';

interface ClassItem {
  id: string;
  nameBn: string;
  nameEn: string;
  gradeLevel: number;
  capacity?: number;
  joinCode?: string | null;
  isActive: boolean;
}

export function ClassesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [academicYearId, setAcademicYearId] = useState<string>('');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    nameBn: '',
    nameEn: '',
    gradeLevel: '10',
    capacity: '80',
    isActive: true,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const canManage = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER'].includes(currentRole);

  const fetchLiveClasses = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [data, years] = await Promise.all([
        academicService.getClasses({ class_type: 'CLASS_GRADE' }),
        academicService.getAcademicYears(),
      ]);
      const activeYear = years.find((year) => year.is_active) || years[0];
      if (activeYear) setAcademicYearId(activeYear.id);
      setClasses(
        (data ?? []).map((c, idx) => ({
          id: c.id,
          nameBn: c.name,
          nameEn: c.name,
          gradeLevel: c.sort_order ?? idx + 1,
          capacity: c.capacity,
          joinCode: c.join_code ?? null,
          isActive: c.is_active,
        })),
      );
    } catch (err) {
      setLoadError(
        isBn
          ? `শ্রেণির তালিকা লোড করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not load classes: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [isBn]);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        const [data, years] = await Promise.all([
          academicService.getClasses({ class_type: 'CLASS_GRADE' }),
          academicService.getAcademicYears(),
        ]);
        if (!isMounted) return;
        const activeYear = years.find((year) => year.is_active) || years[0];
        if (activeYear) setAcademicYearId(activeYear.id);
        setClasses(
          (data ?? []).map((c, idx) => ({
            id: c.id,
            nameBn: c.name,
            nameEn: c.name,
            gradeLevel: c.sort_order ?? idx + 1,
            capacity: c.capacity,
            joinCode: c.join_code ?? null,
            isActive: c.is_active,
          })),
        );
      } catch (err) {
        setLoadError(
          isBn
            ? `শ্রেণির তালিকা লোড করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
            : `Could not load classes: ${err instanceof Error ? err.message : 'Unknown error'}`,
        );
      }
    }

    void initialize();
    return () => {
      isMounted = false;
    };
  }, [isBn]);

  const resetClassForm = () => {
    setFormData({
      nameBn: '',
      nameEn: '',
      gradeLevel: '10',
      capacity: '80',
      isActive: true,
    });
    setFormErrors({});
  };

  const openAddClass = () => {
    setEditingClassId(null);
    resetClassForm();
    setIsFormModalOpen(true);
  };

  const openEditClass = (cls: ClassItem) => {
    setEditingClassId(cls.id);
    setFormData({
      nameBn: cls.nameBn,
      nameEn: cls.nameEn,
      gradeLevel: String(cls.gradeLevel),
      capacity: cls.capacity != null ? String(cls.capacity) : '',
      isActive: cls.isActive,
    });
    setFormErrors({});
    setIsFormModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!formData.nameBn.trim()) {
      errors.nameBn = isBn ? 'শ্রেণির নাম আবশ্যক' : 'Class name is required';
    } else if (formData.nameBn.trim().length > 100) {
      errors.nameBn = isBn
        ? 'শ্রেণির নাম সর্বোচ্চ ১০০ অক্ষরের মধ্যে দিন'
        : 'Class name must be at most 100 characters';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const name = formData.nameBn.trim();
    const nameEn = formData.nameEn.trim() || name;
    const gradeLevel = Number(formData.gradeLevel);
    const capacity = Number(formData.capacity) || undefined;

    if (!editingClassId && !academicYearId) {
      setFormErrors({
        nameBn: isBn
          ? 'সক্রিয় শিক্ষাবর্ষ পাওয়া যায়নি। আগে একাডেমিক পেজ থেকে শিক্ষাবর্ষ তৈরি করুন।'
          : 'No active academic year found. Create one from the Academic page first.',
      });
      return;
    }

    try {
      if (editingClassId) {
        const updated = await academicService.updateClass(editingClassId, {
          name,
          sort_order: gradeLevel,
          capacity,
          is_active: formData.isActive,
        });
        setClasses((prev) =>
          prev.map((item) =>
            item.id === editingClassId
              ? {
                  ...item,
                  nameBn: updated.name,
                  nameEn: updated.name,
                  gradeLevel: updated.sort_order ?? gradeLevel,
                  capacity: updated.capacity ?? capacity,
                  joinCode: updated.join_code ?? item.joinCode ?? null,
                  isActive: updated.is_active,
                }
              : item,
          ),
        );
        setSuccessMessage(
          isBn ? `${name} সফলভাবে আপডেট হয়েছে।` : `${nameEn} updated successfully.`,
        );
      } else {
        const created = await academicService.createClass({
          name,
          code: `c${gradeLevel}-${Date.now().toString(36)}`,
          class_type: 'CLASS_GRADE',
          academic_year: academicYearId,
          sort_order: gradeLevel,
          capacity,
          is_active: true,
        });
        setClasses((prev) => [
          {
            id: created.id,
            nameBn: created.name,
            nameEn: created.name,
            gradeLevel: created.sort_order ?? gradeLevel,
            capacity: created.capacity ?? capacity,
            joinCode: created.join_code ?? null,
            isActive: created.is_active,
          },
          ...prev,
        ]);
        setSuccessMessage(
          created.join_code
            ? isBn
              ? `${name} যুক্ত হয়েছে। শিক্ষার্থীদের ক্লাস কোড: ${created.join_code}`
              : `${nameEn} added. Student Class Code: ${created.join_code}`
            : isBn
              ? `${name} সফলভাবে যুক্ত করা হয়েছে।`
              : `${nameEn} added successfully.`,
        );
      }
      setIsFormModalOpen(false);
      setEditingClassId(null);
      resetClassForm();
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      const apiMsg = getApiErrorMessage(
        err,
        isBn ? 'bn' : 'en',
        isBn
          ? 'সঠিক শ্রেণির নাম দিয়ে আবার চেষ্টা করুন।'
          : 'Please enter a valid class name and try again.',
      );
      setFormErrors({
        nameBn: isBn ? `শ্রেণি সংরক্ষণ ব্যর্থ: ${apiMsg}` : `Class save failed: ${apiMsg}`,
      });
    }
  };

  const handleArchiveClass = async (id: string) => {
    try {
      await academicService.archiveClass(id);
      setClasses((prev) => prev.map((c) => (c.id === id ? { ...c, isActive: false } : c)));
      setSuccessMessage(isBn ? 'শ্রেণি সফলভাবে আর্কাইভ করা হয়েছে।' : 'Class successfully archived.');
    } catch (err) {
      setSuccessMessage(
        isBn
          ? `আর্কাইভ ব্যর্থ: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Archive failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setTimeout(() => setSuccessMessage(null), 6000);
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
          <Button variant="outline" size="sm" onClick={fetchLiveClasses} className="gap-1">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isBn ? 'পুনরায় চেষ্টা' : 'Retry'}</span>
          </Button>
        </div>
      )}

      {/* Summary Header */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <School className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'বিদ্যালয়ের শ্রেণি কাঠামো ব্যবস্থাপনা' : 'School Class Structure'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? `মোট ${classes.length}টি শ্রেণি`
                  : `${classes.length} ${classes.length === 1 ? 'class' : 'classes'}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canManage && (
              <Button
                variant="primary"
                className="gap-1.5 self-start sm:self-auto"
                onClick={openAddClass}
              >
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'নতুন শ্রেণি তৈরি' : 'Add Class'}</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Class Cards Grid */}
      {isLoading && classes.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => (
            <Card
              key={cls.id}
              onClick={canManage ? () => openEditClass(cls) : undefined}
              className={`border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900 ${
                canManage ? 'cursor-pointer' : ''
              }`}
            >
              <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {isBn ? cls.nameBn : cls.nameEn}
                    </CardTitle>
                    <span className="text-xs text-slate-500">
                      {isBn ? `গ্রেড লেভেল: ${cls.gradeLevel}` : `Grade Level: ${cls.gradeLevel}`}
                    </span>
                  </div>
                  <Badge variant={cls.isActive ? 'success' : 'default'} className="text-xs">
                    {cls.isActive ? (isBn ? 'সক্রিয়' : 'Active') : isBn ? 'আর্কাইভড' : 'Archived'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                {typeof cls.capacity === 'number' && (
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{isBn ? 'আসন সক্ষমতা:' : 'Capacity:'}</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {cls.capacity} {isBn ? 'জন' : 'students'}
                    </span>
                  </div>
                )}

                {cls.joinCode && (
                  <div
                    onClick={(event) => event.stopPropagation()}
                    className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30"
                  >
                    <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                      {isBn ? 'শিক্ষার্থীদের ক্লাস কোড' : 'Student Class Code'}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <code className="rounded border border-emerald-200 bg-white px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
                        {cls.joinCode}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 gap-1 px-2 text-[11px]"
                        onClick={async (event) => {
                          event.stopPropagation();
                          if (!cls.joinCode) return;
                          try {
                            await navigator.clipboard.writeText(cls.joinCode);
                            setCopiedCodeId(cls.id);
                            setTimeout(() => setCopiedCodeId(null), 2000);
                          } catch {
                            // Clipboard unavailable.
                          }
                        }}
                      >
                        {copiedCodeId === cls.id ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>
                          {copiedCodeId === cls.id
                            ? isBn
                              ? 'কপি'
                              : 'Copied'
                            : isBn
                              ? 'কপি'
                              : 'Copy'}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 gap-1 px-2 text-[11px]"
                        onClick={async (event) => {
                          event.stopPropagation();
                          if (!cls.joinCode || typeof window === 'undefined') return;
                          const url = `${window.location.origin}/register?class_code=${encodeURIComponent(cls.joinCode)}`;
                          try {
                            await navigator.clipboard.writeText(url);
                            setCopiedLinkId(cls.id);
                            setTimeout(() => setCopiedLinkId(null), 2000);
                          } catch {
                            // Clipboard unavailable.
                          }
                        }}
                      >
                        {copiedLinkId === cls.id ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Link2 className="h-3 w-3" />
                        )}
                        <span>
                          {copiedLinkId === cls.id
                            ? isBn
                              ? 'লিংক কপি'
                              : 'Link Copied'
                            : isBn
                              ? 'ইনভাইট লিংক'
                              : 'Invite Link'}
                        </span>
                      </Button>
                    </div>
                  </div>
                )}

                {canManage && (
                  <div className="flex justify-end gap-1 pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 text-xs text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                      onClick={(event) => {
                        event.stopPropagation();
                        openEditClass(cls);
                      }}
                      aria-label={isBn ? `${cls.nameBn} সম্পাদনা করুন` : `Edit ${cls.nameEn}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                    </Button>
                    {cls.isActive && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        onClick={(event) => {
                          event.stopPropagation();
                          void handleArchiveClass(cls.id);
                        }}
                        aria-label={isBn ? `${cls.nameBn} আর্কাইভ করুন` : `Archive ${cls.nameEn}`}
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

      {!isLoading && classes.length === 0 && (
        <Card className="border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <School className="h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {isBn ? 'এখনো কোনো শ্রেণি নেই' : 'No classes yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'সক্রিয় শিক্ষাবর্ষের জন্য প্রথম শ্রেণি তৈরি করুন।'
                : 'Create your first class for the active academic year.'}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Add / Edit Class Modal (DEC-05: No section inputs) */}
      <Dialog open={isFormModalOpen} onOpenChange={setIsFormModalOpen}>
        <DialogContent
          onClose={() => {
            setIsFormModalOpen(false);
            setEditingClassId(null);
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {editingClassId
                ? isBn
                  ? 'শ্রেণি সম্পাদনা করুন'
                  : 'Edit Class'
                : isBn
                  ? 'নতুন শ্রেণি যুক্ত করুন'
                  : 'Add New Class'}
            </DialogTitle>
            <DialogDescription>
              {isBn ? 'শিক্ষাবর্ষের জন্য শ্রেণি কাঠামো নির্ধারণ করুন।' : 'Configure class grade details.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveClass} className="space-y-4 pt-2">
            <div>
              <label
                htmlFor="class-name-bn"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'শ্রেণির নাম (বাংলায়) *' : 'Class Name (Bangla) *'}
              </label>
              <Input
                id="class-name-bn"
                value={formData.nameBn}
                maxLength={100}
                onChange={(e) => setFormData((prev) => ({ ...prev, nameBn: e.target.value }))}
                placeholder="যেমন: ৫ম শ্রেণি"
                error={formErrors.nameBn}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="class-grade-level"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'গ্রেড লেভেল *' : 'Grade Level *'}
                </label>
                <Input
                  id="class-grade-level"
                  type="number"
                  min="1"
                  max="12"
                  value={formData.gradeLevel}
                  onChange={(e) => setFormData((prev) => ({ ...prev, gradeLevel: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="class-capacity"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'আসন সক্ষমতা (ক্যাপাসিটি) *' : 'Seat Capacity *'}
              </label>
              <Input
                id="class-capacity"
                type="number"
                min="10"
                max="200"
                value={formData.capacity}
                onChange={(e) => setFormData((prev) => ({ ...prev, capacity: e.target.value }))}
                placeholder="যেমন: ৮০"
              />
            </div>

            {editingClassId && (
              <Checkbox
                id="class-active"
                checked={formData.isActive}
                onChange={(e) => setFormData((prev) => ({ ...prev, isActive: e.target.checked }))}
                label={isBn ? 'সক্রিয় শ্রেণি' : 'Active class'}
                description={
                  isBn
                    ? 'নিষ্ক্রিয় করলে শ্রেণিটি তালিকায় আর্কাইভড হিসেবে দেখাবে।'
                    : 'Deactivating archives the class in the list.'
                }
              />
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsFormModalOpen(false);
                  setEditingClassId(null);
                }}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {editingClassId
                  ? isBn
                    ? 'পরিবর্তন সংরক্ষণ করুন'
                    : 'Save Changes'
                  : isBn
                    ? 'শ্রেণি তৈরি করুন'
                    : 'Create Class'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
