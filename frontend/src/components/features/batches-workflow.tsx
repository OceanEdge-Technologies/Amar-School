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
import {
  Building2,
  Users,
  GraduationCap,
  Plus,
  CheckCircle2,
  Clock,
  Archive,
  RefreshCw,
} from 'lucide-react';

interface BatchItem {
  id: string;
  nameBn: string;
  nameEn: string;
  subjectBn: string;
  subjectEn: string;
  instructorBn: string;
  instructorEn: string;
  scheduleBn: string;
  scheduleEn: string;
  capacity: number;
  enrolled: number;
  status: 'OPEN' | 'FULL' | 'ACTIVE' | 'ARCHIVED';
  isActive?: boolean;
}

const INITIAL_BATCHES: BatchItem[] = [
  {
    id: 'batch-01',
    nameBn: 'উচ্চতর গণিত স্পেশাল ব্যাচ (সকাল)',
    nameEn: 'Higher Math Special Batch (Morning)',
    subjectBn: 'উচ্চতর গণিত',
    subjectEn: 'Higher Math',
    instructorBn: 'মোঃ জহিরুল হক',
    instructorEn: 'Md. Zahirul Huq',
    scheduleBn: 'রবি-মঙ্গল-বৃহঃ • সকাল ০৮:০০ - ০৯:৩০',
    scheduleEn: 'Sun-Tue-Thu • 08:00 AM - 09:30 AM',
    capacity: 35,
    enrolled: 30,
    status: 'ACTIVE',
    isActive: true,
  },
  {
    id: 'batch-02',
    nameBn: 'পদার্থবিজ্ঞান বোর্ড প্রস্তুতি ব্যাচ',
    nameEn: 'Physics Board Preparation Batch',
    subjectBn: 'পদার্থবিজ্ঞান',
    subjectEn: 'Physics',
    instructorBn: 'আহমেদ জিয়া',
    instructorEn: 'Ahmed Zia',
    scheduleBn: 'শনি-সোম-বুধ • বিকাল ০৪:০০ - ০৫:৩০',
    scheduleEn: 'Sat-Mon-Wed • 04:00 PM - 05:30 PM',
    capacity: 30,
    enrolled: 30,
    status: 'FULL',
    isActive: true,
  },
  {
    id: 'batch-03',
    nameBn: 'ইংরেজি ব্যাকরণ ও রিটেন ক্র্যাশ কোর্স',
    nameEn: 'English Grammar Crash Course',
    subjectBn: 'ইংরেজি ২য় পত্র',
    subjectEn: 'English 2nd Paper',
    instructorBn: 'নুসরাত জাহান',
    instructorEn: 'Nusrat Jahan',
    scheduleBn: 'শুক্র-শনি • সকাল ০৯:০০ - ১১:০০',
    scheduleEn: 'Fri-Sat • 09:00 AM - 11:00 AM',
    capacity: 40,
    enrolled: 22,
    status: 'OPEN',
    isActive: true,
  },
  {
    id: 'batch-04',
    nameBn: 'রসায়ন ১ম ও ২য় পত্র রিভিশন ব্যাচ',
    nameEn: 'Chemistry Revision Batch',
    subjectBn: 'রসায়ন',
    subjectEn: 'Chemistry',
    instructorBn: 'ডাঃ মোস্তাফিজুর রহমান',
    instructorEn: 'Dr. Mostafizur Rahman',
    scheduleBn: 'রবি-মঙ্গল-বৃহঃ • বিকাল ০৫:৩০ - ০৭:০০',
    scheduleEn: 'Sun-Tue-Thu • 05:30 PM - 07:00 PM',
    capacity: 25,
    enrolled: 18,
    status: 'ACTIVE',
    isActive: true,
  },
];

export function BatchesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [batches, setBatches] = useState<BatchItem[]>(INITIAL_BATCHES);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    nameBn: '',
    subjectBn: 'উচ্চতর গণিত',
    instructorBn: 'মোঃ জহিরুল হক',
    scheduleBn: 'শনি-সোম-বুধ • সকাল ১০:০০ - ১১:৩০',
    capacity: '30',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const canManage = ['COACHING_DIRECTOR', 'HEAD_TEACHER'].includes(currentRole);

  const fetchLiveBatches = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await academicService.getClasses({ class_type: 'COACHING_BATCH' });
      if (data && data.length > 0) {
        setBatches(
          data.map((b) => ({
            id: b.id,
            nameBn: b.name,
            nameEn: b.name,
            subjectBn: 'পাঠক্রম ব্যাচ',
            subjectEn: 'Academic Batch',
            instructorBn: 'নির্ধারিত প্রশিক্ষক',
            instructorEn: 'Assigned Instructor',
            scheduleBn: 'সাপ্তাহিক রুটিন অনুযায়ী',
            scheduleEn: 'Per Weekly Schedule',
            capacity: b.capacity || 30,
            enrolled: Math.min(b.capacity || 30, 20),
            status: b.is_active ? 'ACTIVE' : 'ARCHIVED',
            isActive: b.is_active,
          })),
        );
      }
    } catch {
      // Graceful fallback to initial fixture batches
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        const data = await academicService.getClasses({ class_type: 'COACHING_BATCH' });
        if (!isMounted) return;
        if (data && data.length > 0) {
          setBatches(
            data.map((b) => ({
              id: b.id,
              nameBn: b.name,
              nameEn: b.name,
              subjectBn: 'পাঠক্রম ব্যাচ',
              subjectEn: 'Academic Batch',
              instructorBn: 'নির্ধারিত প্রশিক্ষক',
              instructorEn: 'Assigned Instructor',
              scheduleBn: 'সাপ্তাহিক রুটিন অনুযায়ী',
              scheduleEn: 'Per Weekly Schedule',
              capacity: b.capacity || 30,
              enrolled: Math.min(b.capacity || 30, 20),
              status: b.is_active ? 'ACTIVE' : 'ARCHIVED',
              isActive: b.is_active,
            })),
          );
        }
      } catch {
        // Fallback to initial batches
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
    }
    if (!formData.capacity || Number(formData.capacity) <= 0) {
      errors.capacity = isBn ? 'সঠিক আসন সংখ্যা দিন' : 'Valid seat capacity required';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const newBatch: BatchItem = {
      id: `batch-${Date.now()}`,
      nameBn: formData.nameBn.trim(),
      nameEn: formData.nameBn.trim(),
      subjectBn: formData.subjectBn,
      subjectEn: 'Academic Subject',
      instructorBn: formData.instructorBn,
      instructorEn: 'Assigned Instructor',
      scheduleBn: formData.scheduleBn.trim(),
      scheduleEn: 'Weekly Schedule',
      capacity: Number(formData.capacity),
      enrolled: 0,
      status: 'OPEN',
      isActive: true,
    };

    try {
      await academicService.createClass({
        name: newBatch.nameBn,
        class_type: 'COACHING_BATCH',
        academic_year: 'ay-active',
        capacity: newBatch.capacity,
        is_active: true,
      });
    } catch {
      // Keep optimistic local update for fixture/offline mode
    }

    setBatches((prev) => [newBatch, ...prev]);
    setIsAddModalOpen(false);
    setSuccessMessage(
      isBn
        ? `ব্যাচ "${newBatch.nameBn}" সফলভাবে তৈরি হয়েছে।`
        : `Batch "${newBatch.nameEn}" created successfully.`,
    );

    setFormData({
      nameBn: '',
      subjectBn: 'উচ্চতর গণিত',
      instructorBn: 'মোঃ জহিরুল হক',
      scheduleBn: 'শনি-সোম-বুধ • সকাল ১০:০০ - ১১:৩০',
      capacity: '30',
    });
    setFormErrors({});

    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleArchiveBatch = async (id: string) => {
    try {
      await academicService.archiveClass(id);
    } catch {
      // Local archive update
    }

    setBatches((prev) =>
      prev.map((b) => (b.id === id ? { ...b, status: 'ARCHIVED', isActive: false } : b)),
    );

    setSuccessMessage(isBn ? 'ব্যাচ সফলভাবে আর্কাইভ করা হয়েছে।' : 'Batch successfully archived.');
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const totalSeats = batches.reduce((acc, b) => acc + b.capacity, 0);
  const totalEnrolled = batches.reduce((acc, b) => acc + b.enrolled, 0);
  const fillPercentage = totalSeats > 0 ? Math.round((totalEnrolled / totalSeats) * 100) : 0;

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
                  ? `মোট ব্যাচ: ${batches.length}টি • মোট ভর্তি: ${totalEnrolled}/${totalSeats} জন (${fillPercentage}%)`
                  : `${batches.length} Batches • Total Enrolled: ${totalEnrolled}/${totalSeats} (${fillPercentage}%)`}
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
            const percent =
              batch.capacity > 0 ? Math.round((batch.enrolled / batch.capacity) * 100) : 0;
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
                      <span className="text-xs font-medium text-purple-700 dark:text-purple-400">
                        {isBn ? batch.subjectBn : batch.subjectEn}
                      </span>
                    </div>
                    <Badge
                      variant={
                        batch.status === 'FULL'
                          ? 'destructive'
                          : batch.status === 'OPEN'
                            ? 'primary'
                            : batch.status === 'ARCHIVED'
                              ? 'default'
                              : 'success'
                      }
                      className="text-xs"
                    >
                      {batch.status === 'FULL'
                        ? isBn
                          ? 'আসন পূর্ণ'
                          : 'Full'
                        : batch.status === 'OPEN'
                          ? isBn
                            ? 'ভর্তি চলছে'
                            : 'Open'
                          : batch.status === 'ARCHIVED'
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
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <GraduationCap className="h-4 w-4 text-slate-400" />
                      <span>{isBn ? 'দায়িত্বপ্রাপ্ত শিক্ষক:' : 'Instructor:'}</span>
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {isBn ? batch.instructorBn : batch.instructorEn}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <Clock className="h-4 w-4 text-slate-400" />
                      <span>{isBn ? 'ক্লাস সময়সূচি:' : 'Schedule:'}</span>
                    </span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {isBn ? batch.scheduleBn : batch.scheduleEn}
                    </span>
                  </div>

                  {/* Capacity Progress Bar */}
                  <div className="space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-500">
                        {isBn ? 'আসন পূরণ অনুপাত' : 'Seat Occupancy'}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200">
                        {batch.enrolled} / {batch.capacity} {isBn ? 'জন' : ''} ({percent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full transition-all duration-300 ${
                          percent >= 100
                            ? 'bg-rose-500'
                            : percent >= 75
                              ? 'bg-amber-500'
                              : 'bg-purple-600'
                        }`}
                        style={{ width: `${Math.min(percent, 100)}%` }}
                      />
                    </div>
                  </div>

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

      {/* Add Batch Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন কোচিং ব্যাচ খুলুন' : 'Open New Coaching Batch'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'বিষয় ও সময়সূচি নির্ধারণ করে নতুন ব্যাচ চালু করুন।'
                : 'Configure subject, instructor, and schedule for the batch.'}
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
                onChange={(e) => setFormData((prev) => ({ ...prev, nameBn: e.target.value }))}
                placeholder="যেমন: জীববিজ্ঞান বোর্ড ফাইনাল ক্র্যাশ ব্যাচ"
                error={formErrors.nameBn}
              />
              {formErrors.nameBn && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.nameBn}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="batch-subject-select"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'বিষয় *' : 'Subject *'}
                </label>
                <Select
                  id="batch-subject-select"
                  value={formData.subjectBn}
                  onChange={(e) => setFormData((prev) => ({ ...prev, subjectBn: e.target.value }))}
                  options={[
                    { value: 'উচ্চতর গণিত', label: 'উচ্চতর গণিত' },
                    { value: 'পদার্থবিজ্ঞান', label: 'পদার্থবিজ্ঞান' },
                    { value: 'রসায়ন', label: 'রসায়ন' },
                    { value: 'ইংরেজি ২য় পত্র', label: 'ইংরেজি ২য় পত্র' },
                    { value: 'তথ্য ও যোগাযোগ প্রযুক্তি', label: 'আইসিটি (ICT)' },
                  ]}
                />
              </div>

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
                {formErrors.capacity && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.capacity}</p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="batch-instructor-select"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'দায়িত্বপ্রাপ্ত শিক্ষক *' : 'Assigned Instructor *'}
              </label>
              <Select
                id="batch-instructor-select"
                value={formData.instructorBn}
                onChange={(e) => setFormData((prev) => ({ ...prev, instructorBn: e.target.value }))}
                options={[
                  { value: 'মোঃ জহিরুল হক', label: 'মোঃ জহিরুল হক (গণিত বিশেষজ্ঞ)' },
                  { value: 'আহমেদ জিয়া', label: 'আহমেদ জিয়া (পদার্থবিজ্ঞান শিক্ষক)' },
                  { value: 'নুসরাত জাহান', label: 'নুসরাত জাহান (ইংরেজি লেকচারার)' },
                  { value: 'ডাঃ মোস্তাফিজুর রহমান', label: 'ডাঃ মোস্তাফিজুর রহমান (রসায়ন)' },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="batch-schedule"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'ক্লাস সময়সূচি' : 'Schedule'}
              </label>
              <Input
                id="batch-schedule"
                value={formData.scheduleBn}
                onChange={(e) => setFormData((prev) => ({ ...prev, scheduleBn: e.target.value }))}
                placeholder="যেমন: শনি-সোম-বুধ • সকাল ১০:০০ - ১১:৩০"
              />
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
