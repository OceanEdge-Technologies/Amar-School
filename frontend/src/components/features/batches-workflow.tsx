'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { getApiErrorMessage } from '@/lib/api/errors';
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
import {
  Building2,
  Plus,
  CheckCircle2,
  Archive,
  RefreshCw,
  Copy,
  Check,
  Link2,
} from 'lucide-react';

interface BatchItem {
  id: string;
  nameBn: string;
  nameEn: string;
  capacity?: number;
  joinCode?: string | null;
  status: 'ACTIVE' | 'ARCHIVED';
  isActive: boolean;
}

export function BatchesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [academicYearId, setAcademicYearId] = useState('');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    nameBn: '',
    capacity: '30',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const canManage = ['COACHING_DIRECTOR', 'HEAD_TEACHER'].includes(currentRole);

  const fetchLiveBatches = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [data, years] = await Promise.all([
        academicService.getClasses({ class_type: 'COACHING_BATCH' }),
        academicService.getAcademicYears(),
      ]);
      const activeYear = years.find((year) => year.is_active) || years[0];
      if (activeYear) setAcademicYearId(activeYear.id);
      setBatches(
        (data ?? []).map((b) => ({
          id: b.id,
          nameBn: b.name,
          nameEn: b.name,
          capacity: b.capacity,
          joinCode: b.join_code ?? null,
          status: b.is_active ? 'ACTIVE' : 'ARCHIVED',
          isActive: b.is_active,
        })),
      );
    } catch (err) {
      setLoadError(
        isBn
          ? `ব্যাচের তালিকা লোড করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not load batches: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        const [data, years] = await Promise.all([
          academicService.getClasses({ class_type: 'COACHING_BATCH' }),
          academicService.getAcademicYears(),
        ]);
        if (!isMounted) return;
        const activeYear = years.find((year) => year.is_active) || years[0];
        if (activeYear) setAcademicYearId(activeYear.id);
        setBatches(
          (data ?? []).map((b) => ({
            id: b.id,
            nameBn: b.name,
            nameEn: b.name,
            capacity: b.capacity,
            joinCode: b.join_code ?? null,
            status: b.is_active ? 'ACTIVE' : 'ARCHIVED',
            isActive: b.is_active,
          })),
        );
      } catch (err) {
        setLoadError(
          isBn
            ? `ব্যাচের তালিকা লোড করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
            : `Could not load batches: ${err instanceof Error ? err.message : 'Unknown error'}`,
        );
      }
    }

    void initialize();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!formData.nameBn.trim()) {
      errors.nameBn = isBn ? 'ব্যাচের নাম আবশ্যক' : 'Batch name is required';
    } else if (formData.nameBn.trim().length > 100) {
      errors.nameBn = isBn
        ? 'ব্যাচের নাম সর্বোচ্চ ১০০ অক্ষরের মধ্যে দিন'
        : 'Batch name must be at most 100 characters';
    }
    if (!formData.capacity || Number(formData.capacity) <= 0) {
      errors.capacity = isBn ? 'সঠিক আসন সংখ্যা দিন' : 'Valid seat capacity required';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    if (!academicYearId) {
      setFormErrors({
        nameBn: isBn
          ? 'সক্রিয় শিক্ষাবর্ষ পাওয়া যায়নি। আগে একাডেমিক পেজ থেকে শিক্ষাবর্ষ তৈরি করুন।'
          : 'No active academic year found. Create one from the Academic page first.',
      });
      return;
    }

    const newBatch: BatchItem = {
      id: `batch-${Date.now()}`,
      nameBn: formData.nameBn.trim(),
      nameEn: formData.nameBn.trim(),
      capacity: Number(formData.capacity),
      status: 'ACTIVE',
      isActive: true,
    };

    try {
      const created = await academicService.createClass({
        name: newBatch.nameBn,
        code: `batch-${Date.now().toString(36)}`,
        class_type: 'COACHING_BATCH',
        academic_year: academicYearId,
        capacity: newBatch.capacity,
        is_active: true,
      });
      setBatches((prev) => [
        {
          id: created.id,
          nameBn: created.name,
          nameEn: created.name,
          capacity: created.capacity ?? newBatch.capacity,
          joinCode: created.join_code ?? null,
          status: created.is_active ? 'ACTIVE' : 'ARCHIVED',
          isActive: created.is_active,
        },
        ...prev,
      ]);
      setIsAddModalOpen(false);
      setSuccessMessage(
        created.join_code
          ? isBn
            ? `ব্যাচ "${newBatch.nameBn}" তৈরি হয়েছে। শিক্ষার্থীদের ব্যাচ কোড: ${created.join_code}`
            : `Batch "${newBatch.nameEn}" created. Student Batch Code: ${created.join_code}`
          : isBn
            ? `ব্যাচ "${newBatch.nameBn}" সফলভাবে তৈরি হয়েছে।`
            : `Batch "${newBatch.nameEn}" created successfully.`,
      );
    } catch (err) {
      const apiMsg = getApiErrorMessage(
        err,
        isBn ? 'bn' : 'en',
        isBn
          ? 'সঠিক ব্যাচের নাম দিয়ে আবার চেষ্টা করুন।'
          : 'Please enter a valid batch name and try again.',
      );
      setFormErrors({
        nameBn: isBn ? `ব্যাচ তৈরি করা যায়নি: ${apiMsg}` : `Could not create the batch: ${apiMsg}`,
      });
      return;
    }

    setFormData({
      nameBn: '',
      capacity: '30',
    });
    setFormErrors({});

    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleArchiveBatch = async (id: string) => {
    try {
      await academicService.archiveClass(id);
    } catch (err) {
      setLoadError(
        isBn
          ? `ব্যাচ আর্কাইভ করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not archive the batch: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
      return;
    }

    setBatches((prev) =>
      prev.map((b) => (b.id === id ? { ...b, status: 'ARCHIVED', isActive: false } : b)),
    );

    setSuccessMessage(isBn ? 'ব্যাচ সফলভাবে আর্কাইভ করা হয়েছে।' : 'Batch successfully archived.');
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

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span>{loadError}</span>
          <Button variant="outline" size="sm" onClick={fetchLiveBatches} className="gap-1">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isBn ? 'পুনরায় চেষ্টা' : 'Retry'}</span>
          </Button>
        </div>
      )}

      {/* Header Overview Card */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'কোচিং ব্যাচ ও আসন ব্যবস্থাপনা' : 'Coaching Batches & Enrollment'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? `মোট ${batches.length}টি ব্যাচ`
                  : `${batches.length} ${batches.length === 1 ? 'batch' : 'batches'}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canManage && (
              <Button
                variant="primary"
                className="gap-1.5 self-start sm:self-auto"
                onClick={() => setIsAddModalOpen(true)}
              >
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'নতুন ব্যাচ খুলুন' : 'Create Batch'}</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Batches Grid */}
      {isLoading && batches.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {batches.map((batch) => {
            return (
              <Card
                key={batch.id}
                className="border-slate-200 bg-white shadow-xs transition-colors hover:border-purple-300 dark:border-slate-800 dark:bg-slate-900"
              >
                <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {isBn ? batch.nameBn : batch.nameEn}
                      </CardTitle>
                    </div>
                    <Badge
                      variant={batch.status === 'ARCHIVED' ? 'default' : 'success'}
                      className="text-xs"
                    >
                      {batch.status === 'ARCHIVED'
                        ? isBn
                          ? 'আর্কাইভড'
                          : 'Archived'
                        : isBn
                          ? 'সক্রিয়'
                          : 'Active'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3.5 pt-4">
                  {typeof batch.capacity === 'number' && (
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{isBn ? 'আসন সক্ষমতা:' : 'Capacity:'}</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {batch.capacity} {isBn ? 'জন' : 'students'}
                      </span>
                    </div>
                  )}

                  {batch.joinCode && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                      <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                        {isBn ? 'শিক্ষার্থীদের ব্যাচ কোড' : 'Student Batch Code'}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <code className="rounded border border-emerald-200 bg-white px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
                          {batch.joinCode}
                        </code>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-6 gap-1 px-2 text-[11px]"
                          onClick={async () => {
                            if (!batch.joinCode) return;
                            try {
                              await navigator.clipboard.writeText(batch.joinCode);
                              setCopiedCodeId(batch.id);
                              setTimeout(() => setCopiedCodeId(null), 2000);
                            } catch {
                              // Clipboard unavailable.
                            }
                          }}
                        >
                          {copiedCodeId === batch.id ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedCodeId === batch.id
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
                          onClick={async () => {
                            if (!batch.joinCode || typeof window === 'undefined') return;
                            const url = `${window.location.origin}/register?class_code=${encodeURIComponent(batch.joinCode)}`;
                            try {
                              await navigator.clipboard.writeText(url);
                              setCopiedLinkId(batch.id);
                              setTimeout(() => setCopiedLinkId(null), 2000);
                            } catch {
                              // Clipboard unavailable.
                            }
                          }}
                        >
                          {copiedLinkId === batch.id ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Link2 className="h-3 w-3" />
                          )}
                          <span>
                            {copiedLinkId === batch.id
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

                  {canManage && batch.status !== 'ARCHIVED' && (
                    <div className="flex justify-end pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        onClick={() => handleArchiveBatch(batch.id)}
                        aria-label={isBn ? `${batch.nameBn} আর্কাইভ করুন` : `Archive ${batch.nameEn}`}
                      >
                        <Archive className="h-3.5 w-3.5" />
                        <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {!isLoading && batches.length === 0 && (
        <Card className="border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <Building2 className="h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {isBn ? 'এখনো কোনো ব্যাচ নেই' : 'No batches yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'সক্রিয় শিক্ষাবর্ষের জন্য প্রথম কোচিং ব্যাচ তৈরি করুন।'
                : 'Create your first coaching batch for the active academic year.'}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Add Batch Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন কোচিং ব্যাচ খুলুন' : 'Open New Coaching Batch'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'নতুন কোচিং ব্যাচের নাম ও আসন সংখ্যা নির্ধারণ করুন।'
                : 'Set the batch name and seat capacity.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddBatch} className="space-y-4 pt-2">
            <div>
              <label
                htmlFor="batch-name-bn"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'ব্যাচের নাম (বাংলায়) *' : 'Batch Name (Bangla) *'}
              </label>
              <Input
                id="batch-name-bn"
                value={formData.nameBn}
                maxLength={100}
                onChange={(e) => setFormData((prev) => ({ ...prev, nameBn: e.target.value }))}
                placeholder="যেমন: জীববিজ্ঞান বোর্ড ফাইনাল ক্র্যাশ ব্যাচ"
                error={formErrors.nameBn}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="batch-capacity"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'আসন সংখ্যা *' : 'Seat Capacity *'}
                </label>
                <Input
                  id="batch-capacity"
                  type="number"
                  min="5"
                  max="100"
                  value={formData.capacity}
                  onChange={(e) => setFormData((prev) => ({ ...prev, capacity: e.target.value }))}
                  error={formErrors.capacity}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'ব্যাচ চালু করুন' : 'Confirm & Open Batch'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
