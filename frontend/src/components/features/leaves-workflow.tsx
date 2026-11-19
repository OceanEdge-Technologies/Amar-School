'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { leaveService } from '@/lib/api/leave-service';
import { LeaveApplicationRecord, LeaveStatusValue } from '@/lib/api/types';
import { formatNumber } from '@/lib/i18n/formatters';
import { Card, CardContent } from '@/components/ui/card';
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
  CalendarDays,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  ShieldCheck,
  XCircle,
  Undo2,
  Search,
} from 'lucide-react';

const APPLY_ROLES = ['STUDENT', 'TEACHER'];
const LEADERSHIP_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR'];

function statusBadge(status: LeaveStatusValue, isBn: boolean) {
  if (status === 'APPROVED') {
    return (
      <Badge variant="success" className="text-[11px]">
        {isBn ? 'অনুমোদিত' : 'Approved'}
      </Badge>
    );
  }
  if (status === 'REJECTED') {
    return (
      <Badge variant="outline" className="border-rose-300 text-[11px] text-rose-700">
        {isBn ? 'প্রত্যাখ্যাত' : 'Rejected'}
      </Badge>
    );
  }
  if (status === 'WITHDRAWN') {
    return (
      <Badge variant="outline" className="text-[11px] text-slate-500">
        {isBn ? 'প্রত্যাহৃত' : 'Withdrawn'}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-amber-300 text-[11px] text-amber-700">
      {isBn ? 'অপেক্ষমাণ' : 'Pending'}
    </Badge>
  );
}

function todayPlus(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function LeavesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, user } = useSession();

  const canApply = APPLY_ROLES.includes(currentRole);
  const isLeadership = LEADERSHIP_ROLES.includes(currentRole);
  const isTeacher = currentRole === 'TEACHER';

  const [leaves, setLeaves] = useState<LeaveApplicationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    startDate: todayPlus(1),
    endDate: todayPlus(2),
    reason: '',
  });
  const [decisionTarget, setDecisionTarget] = useState<LeaveApplicationRecord | null>(null);
  const [decisionType, setDecisionType] = useState<'approve' | 'reject'>('approve');
  const [decisionComment, setDecisionComment] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const showFeedback = useCallback((success: string | null, error: string | null) => {
    setToastMessage(success);
    setErrorMessage(error);
    if (success || error) {
      setTimeout(() => {
        setToastMessage(null);
        setErrorMessage(null);
      }, 5000);
    }
  }, []);

  const loadLeaves = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await leaveService.getLeaveApplications({ limit: 100 });
      setLeaves(response.results);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Load failed';
      showFeedback(
        null,
        isBn ? `ছুটির আবেদন লোড করা যায়নি: ${message}` : `Failed to load leave requests: ${message}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [isBn, showFeedback]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadLeaves();
  }, [loadLeaves]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return leaves.filter((leave) => {
      const matchesStatus = statusFilter === 'ALL' || leave.status === statusFilter;
      const matchesType = typeFilter === 'ALL' || leave.applicant_type === typeFilter;
      const matchesSearch =
        !query ||
        leave.applicant_name.toLowerCase().includes(query) ||
        leave.student_name.toLowerCase().includes(query) ||
        leave.student_code.toLowerCase().includes(query) ||
        leave.reason.toLowerCase().includes(query);
      return matchesStatus && matchesType && matchesSearch;
    });
  }, [leaves, searchQuery, statusFilter, typeFilter]);

  const pendingCount = leaves.filter((leave) => leave.status === 'PENDING').length;
  const approvedCount = leaves.filter((leave) => leave.status === 'APPROVED').length;

  const canDecide = (leave: LeaveApplicationRecord): boolean => {
    if (leave.status !== 'PENDING') return false;
    if (leave.applicant_type === 'TEACHER') return isLeadership;
    return isTeacher || isLeadership;
  };

  const handleApply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.reason.trim()) {
      showFeedback(null, isBn ? 'ছুটির কারণ আবশ্যক।' : 'A leave reason is required.');
      return;
    }
    setIsSaving(true);
    try {
      const created = await leaveService.createLeave({
        start_date: form.startDate,
        end_date: form.endDate,
        reason: form.reason.trim(),
      });
      setLeaves((prev) => [created, ...prev]);
      setIsApplyOpen(false);
      setForm({ startDate: todayPlus(1), endDate: todayPlus(2), reason: '' });
      showFeedback(
        isBn ? 'ছুটির আবেদন সফলভাবে জমা হয়েছে।' : 'Leave request submitted successfully.',
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Submit failed';
      showFeedback(
        null,
        isBn ? `ছুটির আবেদন জমা ব্যর্থ: ${message}` : `Failed to submit leave: ${message}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDecision = async () => {
    if (!decisionTarget) return;
    try {
      const updated =
        decisionType === 'approve'
          ? await leaveService.approveLeave(decisionTarget.id, decisionComment)
          : await leaveService.rejectLeave(decisionTarget.id, decisionComment);
      setLeaves((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setDecisionTarget(null);
      setDecisionComment('');
      showFeedback(
        decisionType === 'approve'
          ? isBn
            ? 'ছুটির আবেদন অনুমোদিত হয়েছে।'
            : 'Leave approved.'
          : isBn
            ? 'ছুটির আবেদন প্রত্যাখ্যাত হয়েছে।'
            : 'Leave rejected.',
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Decision failed';
      showFeedback(null, isBn ? `সিদ্ধান্ত ব্যর্থ: ${message}` : `Decision failed: ${message}`);
    }
  };

  const handleWithdraw = async (leave: LeaveApplicationRecord) => {
    try {
      const updated = await leaveService.withdrawLeave(leave.id);
      setLeaves((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showFeedback(isBn ? 'আবেদন প্রত্যাহার করা হয়েছে।' : 'Leave request withdrawn.', null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Withdraw failed';
      showFeedback(null, isBn ? `প্রত্যাহার ব্যর্থ: ${message}` : `Withdraw failed: ${message}`);
    }
  };

  if (!canApply && !isLeadership) {
    return (
      <Card className="border-rose-200 bg-rose-50/70 p-6 dark:border-rose-900/60 dark:bg-rose-950/30">
        <div className="flex items-start gap-4">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm text-rose-800 dark:text-rose-300">
            {isBn
              ? 'ছুটি ব্যবস্থাপনায় আপনার প্রবেশাধিকার নেই।'
              : 'You do not have access to leave management.'}
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'মোট আবেদন' : 'Total requests'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(leaves.length, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'অপেক্ষমাণ' : 'Pending'}</p>
            <p className="text-lg font-bold text-amber-700 dark:text-amber-400">
              {formatNumber(pendingCount, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'অনুমোদিত' : 'Approved'}</p>
            <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {formatNumber(approvedCount, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                aria-label={isBn ? 'ছুটির আবেদন খুঁজুন' : 'Search leave requests'}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={isBn ? 'নাম, আইডি বা কারণ খুঁজুন...' : 'Search by name, ID or reason...'}
                className="h-10 pl-9"
              />
            </div>
            <Select
              aria-label={isBn ? 'স্ট্যাটাস ফিল্টার' : 'Status filter'}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: 'ALL', label: isBn ? 'সকল স্ট্যাটাস' : 'All statuses' },
                { value: 'PENDING', label: isBn ? 'অপেক্ষমাণ' : 'Pending' },
                { value: 'APPROVED', label: isBn ? 'অনুমোদিত' : 'Approved' },
                { value: 'REJECTED', label: isBn ? 'প্রত্যাখ্যাত' : 'Rejected' },
                { value: 'WITHDRAWN', label: isBn ? 'প্রত্যাহৃত' : 'Withdrawn' },
              ]}
            />
            <Select
              aria-label={isBn ? 'ধরন ফিল্টার' : 'Type filter'}
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              options={[
                { value: 'ALL', label: isBn ? 'সকল ধরন' : 'All types' },
                { value: 'STUDENT', label: isBn ? 'শিক্ষার্থী' : 'Student' },
                { value: 'TEACHER', label: isBn ? 'শিক্ষক' : 'Teacher' },
              ]}
            />
          </div>
          {canApply && (
            <Button variant="primary" className="h-10 gap-1.5" onClick={() => setIsApplyOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isBn ? 'ছুটির আবেদন জমা দিন' : 'Apply for leave'}</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'ছুটির আবেদন লোড হচ্ছে...' : 'Loading leave requests...'}</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো ছুটির আবেদন নেই' : 'No leave requests'}
          description={
            isBn
              ? 'নতুন আবেদন জমা দিলে বা অনুমোদনের জন্য এলে এখানে দেখা যাবে।'
              : 'Submitted or assignable leave requests will appear here.'
          }
          icon={<CalendarDays className="h-6 w-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((leave) => {
            const isOwn = leave.applicant_name === user?.name;
            return (
              <Card
                key={leave.id}
                className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {leave.applicant_type === 'STUDENT'
                          ? isBn
                            ? leave.student_name || leave.applicant_name
                            : leave.student_name || leave.applicant_name
                          : leave.applicant_name}
                      </h4>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {leave.start_date} → {leave.end_date} •{' '}
                        {isBn
                          ? `${formatNumber(leave.days_count, 'bn')} দিন`
                          : `${leave.days_count} day(s)`}
                      </p>
                    </div>
                    {statusBadge(leave.status, isBn)}
                  </div>

                  <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {leave.reason}
                  </p>

                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      {leave.applicant_type === 'STUDENT'
                        ? isBn
                          ? 'শিক্ষার্থী ছুটি'
                          : 'Student leave'
                        : isBn
                          ? 'শিক্ষক ছুটি'
                          : 'Teacher leave'}
                    </span>
                    <span>{leave.submitted_at.slice(0, 10)}</span>
                  </div>

                  {leave.decisions && leave.decisions.length > 0 && (
                    <div className="rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                      {leave.decisions.map((decision) => (
                        <p key={decision.id}>
                          <span className="font-semibold">{decision.decision}</span> •{' '}
                          {decision.decided_by_name}
                          {decision.comment ? ` — ${decision.comment}` : ''}
                        </p>
                      ))}
                    </div>
                  )}

                  {(canDecide(leave) || (isOwn && leave.status === 'PENDING')) && (
                    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {isOwn && leave.status === 'PENDING' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => handleWithdraw(leave)}
                        >
                          <Undo2 className="mr-1 h-3.5 w-3.5" />
                          {isBn ? 'প্রত্যাহার' : 'Withdraw'}
                        </Button>
                      )}
                      {canDecide(leave) && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs text-emerald-700"
                            onClick={() => {
                              setDecisionTarget(leave);
                              setDecisionType('approve');
                              setDecisionComment('');
                            }}
                          >
                            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                            {isBn ? 'অনুমোদন দিন' : 'Approve'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs text-rose-700"
                            onClick={() => {
                              setDecisionTarget(leave);
                              setDecisionType('reject');
                              setDecisionComment('');
                            }}
                          >
                            <XCircle className="mr-1 h-3.5 w-3.5" />
                            {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={isApplyOpen} onOpenChange={setIsApplyOpen}>
        <DialogContent onClose={() => setIsApplyOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'ছুটির আবেদন জমা দিন' : 'Apply for Leave'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'আবেদনের সময়কাল ও সুস্পষ্ট কারণ উল্লেখ করুন।'
                : 'Specify leave dates and a clear reason.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleApply} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শুরুর তারিখ' : 'Start date'}
                </label>
                <Input
                  type="date"
                  aria-label={isBn ? 'শুরুর তারিখ' : 'Start date'}
                  value={form.startDate}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, startDate: event.target.value }))
                  }
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শেষ তারিখ' : 'End date'}
                </label>
                <Input
                  type="date"
                  aria-label={isBn ? 'শেষ তারিখ' : 'End date'}
                  value={form.endDate}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, endDate: event.target.value }))
                  }
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'কারণ *' : 'Reason *'}
              </label>
              <textarea
                aria-label={isBn ? 'ছুটির কারণ' : 'Leave reason'}
                value={form.reason}
                onChange={(event) => setForm((prev) => ({ ...prev, reason: event.target.value }))}
                rows={4}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                required
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsApplyOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving
                  ? isBn
                    ? 'জমা হচ্ছে...'
                    : 'Submitting...'
                  : isBn
                    ? 'আবেদন জমা দিন'
                    : 'Submit'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!decisionTarget} onOpenChange={(open) => !open && setDecisionTarget(null)}>
        <DialogContent onClose={() => setDecisionTarget(null)}>
          <DialogHeader>
            <DialogTitle>
              {decisionType === 'approve'
                ? isBn
                  ? 'ছুটি অনুমোদন'
                  : 'Approve Leave'
                : isBn
                  ? 'ছুটি প্রত্যাখ্যান'
                  : 'Reject Leave'}
            </DialogTitle>
            <DialogDescription>
              {decisionTarget?.applicant_type === 'STUDENT'
                ? decisionTarget?.student_name
                : decisionTarget?.applicant_name}
            </DialogDescription>
          </DialogHeader>
          <textarea
            aria-label={isBn ? 'মন্তব্য' : 'Comment'}
            value={decisionComment}
            onChange={(event) => setDecisionComment(event.target.value)}
            rows={3}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDecisionTarget(null)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="primary" onClick={handleDecision}>
              {decisionType === 'approve'
                ? isBn
                  ? 'অনুমোদন দিন'
                  : 'Approve'
                : isBn
                  ? 'প্রত্যাখ্যান করুন'
                  : 'Reject'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
