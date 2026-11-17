'use client';

import React, { useState } from 'react';
import { SAMPLE_LEAVE_APPLICATIONS } from '@/fixtures/sample-features';
import { LeaveApplicationRecord } from '@/types/features';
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
import { EmptyState } from '@/components/feedback/empty-state';
import {
  FileText,
  CheckCircle2,
  XCircle,
  Plus,
  Clock,
  Calendar,
  User,
  ShieldCheck,
  ShieldAlert,
  Check,
  X,
} from 'lucide-react';

export function LeavesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, user } = useSession();
  const isHeadTeacherOrDirector =
    currentRole === 'HEAD_TEACHER' || currentRole === 'COACHING_DIRECTOR';

  const [applications, setApplications] =
    useState<LeaveApplicationRecord[]>(SAMPLE_LEAVE_APPLICATIONS);
  const [activeTab, setActiveTab] = useState<'PENDING' | 'HISTORY'>('PENDING');
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<{ applicantName?: string; reason?: string }>({});

  // Form state
  const [formData, setFormData] = useState({
    applicantType: 'STUDENT' as 'STUDENT' | 'TEACHER',
    applicantNameBn: '',
    roleLabelBn: '১০ম শ্রেণি (বিজ্ঞান শাখা)',
    startDate: '2026-11-20',
    endDate: '2026-11-22',
    reasonBn: '',
  });

  const pendingList = applications.filter((a) => a.status === 'PENDING');
  const historyList = applications.filter((a) => a.status !== 'PENDING');

  const handleDecision = (id: string, decision: 'APPROVED' | 'REJECTED') => {
    const app = applications.find((a) => a.id === id);
    if (!app) return;

    // Check anti-self-approval PERM-T008
    const isSelf = Boolean(
      user &&
      (app.applicantId === user.id ||
        (user.name &&
          (app.applicantNameBn?.includes(user.name) ||
            app.applicantNameEn?.includes(user.name) ||
            user.name?.includes(app.applicantNameBn)))),
    );
    if (isSelf) return;

    // D04 Section 6.2: Only Head Teacher or Coaching Director can decide Teacher leave
    if (app.applicantType === 'TEACHER' && !isHeadTeacherOrDirector) return;

    setApplications((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: decision,
              decisionBy: isHeadTeacherOrDirector
                ? isBn
                  ? 'প্রধান শিক্ষক'
                  : 'Head Teacher'
                : isBn
                  ? 'শ্রেণি শিক্ষক'
                  : 'Class Teacher',
            }
          : item,
      ),
    );

    setFeedbackMessage(
      isBn
        ? `আবেদনকারী ${app.applicantNameBn}-এর ছুটির আবেদন ${
            decision === 'APPROVED' ? 'অনুমোদিত' : 'প্রত্যাখ্যাত'
          } হয়েছে।`
        : `Leave application for ${app.applicantNameEn || app.applicantNameBn} was ${
            decision === 'APPROVED' ? 'approved' : 'rejected'
          }.`,
    );
    setTimeout(() => setFeedbackMessage(null), 5000);
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { applicantName?: string; reason?: string } = {};
    if (!formData.applicantNameBn.trim()) {
      errors.applicantName = isBn ? 'আবেদনকারীর নাম আবশ্যক।' : 'Applicant name is required.';
    }
    if (!formData.reasonBn.trim()) {
      errors.reason = isBn ? 'ছুটির সুস্পষ্ট কারণ উল্লেখ করা আবশ্যক।' : 'Reason for leave is required.';
    }
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});

    const newApp: LeaveApplicationRecord = {
      id: `la-${Date.now()}`,
      applicantType: formData.applicantType,
      applicantId: user?.id || `app-${Date.now()}`,
      applicantNameBn: formData.applicantNameBn.trim(),
      applicantNameEn: formData.applicantNameBn.trim(),
      roleLabelBn: formData.roleLabelBn,
      targetClassOrSubject: formData.applicantType === 'STUDENT' ? '১০ম শ্রেণি' : 'বিজ্ঞান বিভাগ',
      startDate: formData.startDate,
      endDate: formData.endDate,
      daysCount: 3,
      reasonBn: formData.reasonBn.trim(),
      reasonEn: formData.reasonBn.trim(),
      status: 'PENDING',
      appliedAt: '২০২৬-১১-১৬',
    };

    setApplications((prev) => [newApp, ...prev]);
    setIsApplyModalOpen(false);
    setFeedbackMessage(
      isBn
        ? `ছুটির আবেদন সফলভাবে জমা হয়েছে। কর্তৃপক্ষের অনুমোদনের জন্য অপেক্ষমাণ।`
        : 'Leave application submitted successfully, pending approval.',
    );
    setFormData({
      applicantType: 'STUDENT',
      applicantNameBn: '',
      roleLabelBn: '১০ম শ্রেণি (বিজ্ঞান শাখা)',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      reasonBn: '',
    });
    setTimeout(() => setFeedbackMessage(null), 5000);
  };

  const displayedList = activeTab === 'PENDING' ? pendingList : historyList;

  return (
    <div className="space-y-6">
      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* Header with Apply Button */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <Calendar className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'ছুটি ব্যবস্থাপনা ও আবেদন অনুমোদন' : 'Leave Management & Approvals'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? `মোট অপেক্ষমাণ আবেদন: ${pendingList.length}টি • মোট অনুমোদিত/নিষ্পন্ন: ${historyList.length}টি`
                  : `${pendingList.length} Pending • ${historyList.length} Processed History`}
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            className="gap-1.5 self-start sm:self-auto"
            onClick={() => setIsApplyModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            <span>{isBn ? 'ছুটির আবেদন জমা দিন' : 'Apply for Leave'}</span>
          </Button>
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab('PENDING')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'PENDING'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>
            {isBn ? 'অপেক্ষমাণ আবেদন' : 'Pending Applications'} ({pendingList.length})
          </span>
        </button>

        <button
          onClick={() => setActiveTab('HISTORY')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'HISTORY'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>
            {isBn ? 'নিষ্পন্ন ও পূর্ববর্তী রেকর্ড' : 'History & Archive'} ({historyList.length})
          </span>
        </button>
      </div>

      {/* Applications List */}
      {displayedList.length === 0 ? (
        <EmptyState
          title={
            activeTab === 'PENDING'
              ? isBn
                ? 'কোনো অপেক্ষমাণ ছুটির আবেদন নেই'
                : 'No pending leave applications'
              : isBn
                ? 'কোনো পূর্ববর্তী ছুটির রেকর্ড নেই'
                : 'No historical records found'
          }
          description={
            isBn
              ? 'নতুন আবেদন জমা হলে এখানে তালিকাভুক্ত হবে।'
              : 'New leave requests will appear here for review.'
          }
          icon={<Calendar className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-4">
          {displayedList.map((app) => (
            <Card
              key={app.id}
              className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <CardContent className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {isBn ? app.applicantNameBn : app.applicantNameEn}
                      </h4>
                      <Badge variant="outline" className="text-xs">
                        {app.applicantType === 'TEACHER'
                          ? isBn
                            ? 'শিক্ষক'
                            : 'Teacher'
                          : isBn
                            ? 'শিক্ষার্থী'
                            : 'Student'}
                      </Badge>
                      <Badge
                        variant={
                          app.status === 'APPROVED'
                            ? 'success'
                            : app.status === 'REJECTED'
                              ? 'destructive'
                              : 'warning'
                        }
                        className="text-xs"
                      >
                        {app.status === 'APPROVED'
                          ? isBn
                            ? 'অনুমোদিত'
                            : 'Approved'
                          : app.status === 'REJECTED'
                            ? isBn
                              ? 'প্রত্যাখ্যাত'
                              : 'Rejected'
                            : isBn
                              ? 'অপেক্ষমাণ'
                              : 'Pending'}
                      </Badge>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {app.roleLabelBn} • {isBn ? 'আবেদনের তারিখ:' : 'Applied on:'} {app.appliedAt}
                    </p>

                    <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                      <span className="mb-0.5 block font-semibold">
                        {isBn ? 'ছুটির কারণ:' : 'Reason for Leave:'}
                      </span>
                      <p>{isBn ? app.reasonBn : app.reasonEn}</p>
                    </div>

                    <div className="flex items-center gap-4 pt-1 text-xs text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {app.startDate} থেকে {app.endDate} ({app.daysCount}{' '}
                          {isBn ? 'দিন' : 'days'})
                        </span>
                      </span>

                      {app.decisionBy && (
                        <span className="text-slate-500">
                          {isBn ? 'সিদ্ধান্ত প্রদানকারী:' : 'Decision by:'} {app.decisionBy}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions for Approver */}
                  {(() => {
                    if (app.status !== 'PENDING') return null;

                    const isTeacherLeave = app.applicantType === 'TEACHER';
                    const isStudentRole = currentRole === 'STUDENT';
                    const isAuthorizedRole = isTeacherLeave
                      ? isHeadTeacherOrDirector
                      : [
                          'HEAD_TEACHER',
                          'COACHING_DIRECTOR',
                          'ASSISTANT_HEAD_TEACHER',
                          'TEACHER',
                        ].includes(currentRole);

                    const isSelf = Boolean(
                      user &&
                      (app.applicantId === user.id ||
                        (user.name &&
                          (app.applicantNameBn?.includes(user.name) ||
                            app.applicantNameEn?.includes(user.name) ||
                            user.name?.includes(app.applicantNameBn)))),
                    );

                    if (isSelf) {
                      return (
                        <div className="flex flex-col items-end gap-1.5 pt-2 sm:pt-0">
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                            <ShieldAlert className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                            <span>
                              {isBn
                                ? 'নিজের ছুটির আবেদন নিজে অনুমোদন করা যাবে না (PERM-T008)'
                                : 'Cannot approve own leave application (PERM-T008)'}
                            </span>
                          </span>
                          <div className="flex gap-2 opacity-50">
                            <Button
                              variant="primary"
                              size="sm"
                              disabled
                              className="h-8 gap-1 bg-emerald-600 text-xs text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>{isBn ? 'অনুমোদন দিন' : 'Approve'}</span>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled
                              className="h-8 gap-1 border-rose-200 text-xs text-rose-600 dark:border-rose-900"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                            </Button>
                          </div>
                        </div>
                      );
                    }

                    if (isTeacherLeave && !isHeadTeacherOrDirector) {
                      return (
                        <div className="pt-2 sm:pt-0">
                          <Badge
                            variant="outline"
                            className="border-slate-300 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400"
                          >
                            {isBn
                              ? 'শুধুমাত্র প্রধান শিক্ষক শিক্ষকগণের ছুটি অনুমোদন করতে পারেন (D04)'
                              : 'Only Head Teacher can decide teacher leaves (D04)'}
                          </Badge>
                        </div>
                      );
                    }

                    if (isAuthorizedRole && !isStudentRole) {
                      return (
                        <div className="flex shrink-0 items-center gap-2 self-end pt-2 sm:self-start sm:pt-0">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleDecision(app.id, 'APPROVED')}
                            className="h-9 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                          >
                            <Check className="h-4 w-4" />
                            <span>{isBn ? 'অনুমোদন দিন' : 'Approve'}</span>
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDecision(app.id, 'REJECTED')}
                            className="h-9 gap-1 border-rose-200 text-xs text-rose-600 hover:bg-rose-50 dark:border-rose-900"
                          >
                            <X className="h-4 w-4" />
                            <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                          </Button>
                        </div>
                      );
                    }

                    return null;
                  })()}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Apply Leave Modal */}
      <Dialog open={isApplyModalOpen} onOpenChange={setIsApplyModalOpen}>
        <DialogContent onClose={() => setIsApplyModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'ছুটির আবেদনপত্র জমা দিন' : 'Apply for Leave'}</DialogTitle>
            <DialogDescription>
              {isBn ? 'আবেদনের সময়কাল ও সুস্পষ্ট কারণ উল্লেখ করুন।' : 'Specify leave dates and reason.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleApply} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'আবেদনকারীর ধরন *' : 'Applicant Type *'}
              </label>
              <Select
                value={formData.applicantType}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    applicantType: e.target.value as 'STUDENT' | 'TEACHER',
                    roleLabelBn:
                      e.target.value === 'STUDENT'
                        ? '১০ম শ্রেণি (বিজ্ঞান শাখা)'
                        : 'সহকারী শিক্ষক (পদার্থবিজ্ঞান)',
                  }))
                }
                options={[
                  { value: 'STUDENT', label: isBn ? 'শিক্ষার্থী' : 'Student' },
                  { value: 'TEACHER', label: isBn ? 'শিক্ষক' : 'Teacher' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'আবেদনকারীর নাম *' : 'Applicant Full Name *'}
              </label>
              <Input
                value={formData.applicantNameBn}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, applicantNameBn: e.target.value }));
                  if (formErrors.applicantName) {
                    setFormErrors((prev) => ({ ...prev, applicantName: undefined }));
                  }
                }}
                placeholder="যেমন: সাকিব হাসান (রোল: ০১)"
              />
              {formErrors.applicantName && (
                <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {formErrors.applicantName}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'ছুটি শুরুর তারিখ *' : 'Start Date *'}
                </label>
                <Input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData((prev) => ({ ...prev, startDate: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'ছুটি শেষের তারিখ *' : 'End Date *'}
                </label>
                <Input
                  type="date"
                  value={formData.endDate}
                  onChange={(e) => setFormData((prev) => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'ছুটির সুস্পষ্ট কারণ *' : 'Reason for Leave *'}
              </label>
              <textarea
                value={formData.reasonBn}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, reasonBn: e.target.value }));
                  if (formErrors.reason) {
                    setFormErrors((prev) => ({ ...prev, reason: undefined }));
                  }
                }}
                rows={3}
                className="w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-emerald-500 focus:outline-hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                placeholder="অসুস্থতাজনিত বা পারিবারিক কারণ লিখুন..."
              />
              {formErrors.reason && (
                <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {formErrors.reason}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsApplyModalOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'আবেদন জমা দিন' : 'Submit Application'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
