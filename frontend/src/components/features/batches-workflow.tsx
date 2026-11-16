'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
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
  Calendar,
  Clock,
  BookOpen,
  TrendingUp,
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
  status: 'OPEN' | 'FULL' | 'ACTIVE';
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
  },
];

export function BatchesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [batches, setBatches] = useState<BatchItem[]>(INITIAL_BATCHES);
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

  const handleAddBatch = (e: React.FormEvent) => {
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
    };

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

  const totalSeats = batches.reduce((acc, b) => acc + b.capacity, 0);
  const totalEnrolled = batches.reduce((acc, b) => acc + b.enrolled, 0);
  const fillPercentage = Math.round((totalEnrolled / totalSeats) * 100);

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
        </CardContent>
      </Card>

      {/* Batches Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {batches.map((batch) => {
          const percent = Math.round((batch.enrolled / batch.capacity) * 100);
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
                          : percent >= 80
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(percent, 100)}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Add Batch Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন কোচিং ব্যাচ খুলুন' : 'Create Coaching Batch'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'ব্যাচের বিষয়, সময়সূচি ও আসন সংখ্যা নির্ধারণ করুন।'
                : 'Configure batch subject, schedule, and seating capacity.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddBatch} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'ব্যাচের নাম (বাংলায়) *' : 'Batch Name (Bangla) *'}
              </label>
              <Input
                value={formData.nameBn}
                onChange={(e) => setFormData((prev) => ({ ...prev, nameBn: e.target.value }))}
                placeholder="যেমন: জীববিজ্ঞান মেডিকেল প্রস্তুতি ব্যাচ"
                error={formErrors.nameBn}
              />
              {formErrors.nameBn && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.nameBn}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'বিষয় *' : 'Subject *'}
                </label>
                <Select
                  value={formData.subjectBn}
                  onChange={(e) => setFormData((prev) => ({ ...prev, subjectBn: e.target.value }))}
                  options={[
                    { value: 'উচ্চতর গণিত', label: 'উচ্চতর গণিত' },
                    { value: 'পদার্থবিজ্ঞান', label: 'পদার্থবিজ্ঞান' },
                    { value: 'রসায়ন', label: 'রসায়ন' },
                    { value: 'ইংরেজি ২য় পত্র', label: 'ইংরেজি ২য় পত্র' },
                    { value: 'জীববিজ্ঞান', label: 'জীববিজ্ঞান' },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'সর্বোচ্চ আসন *' : 'Max Capacity *'}
                </label>
                <Input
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
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'দায়িত্বপ্রাপ্ত শিক্ষক *' : 'Instructor *'}
              </label>
              <Select
                value={formData.instructorBn}
                onChange={(e) => setFormData((prev) => ({ ...prev, instructorBn: e.target.value }))}
                options={[
                  { value: 'মোঃ জহিরুল হক', label: 'মোঃ জহিরুল হক (গণিত)' },
                  { value: 'আহমেদ জিয়া', label: 'আহমেদ জিয়া (পদার্থবিজ্ঞান)' },
                  { value: 'নুসরাত জাহান', label: 'নুসরাত জাহান (ইংরেজি)' },
                  { value: 'ডাঃ মোস্তাফিজুর রহমান', label: 'ডাঃ মোস্তাফিজুর রহমান (রসায়ন)' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'সাপ্তাহিক সময়সূচি *' : 'Schedule *'}
              </label>
              <Input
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
                {isBn ? 'ব্যাচ তৈরি করুন' : 'Confirm Create'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
