'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { getApiErrorMessage } from '@/lib/api/errors';
import {
  ExpiryState,
  PlatformAuditLogRecord,
  PlatformInstitutionSummary,
  PlatformOverviewResponse,
  PlatformPaymentRecord,
  PlatformPlanAssignmentRecord,
  PlatformPlanRecord,
  PlatformUserRecord,
  platformService,
} from '@/lib/api/platform-service';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import {
  AlertCircle,
  Banknote,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  History,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';

type AdminTab = 'overview' | 'institutions' | 'plans' | 'payments' | 'users' | 'audit';
type ExpiryFilter = 'ALL' | 'expiring_soon' | 'expired' | 'active' | 'no_plan';

function formatMoney(amount: string | number | null | undefined, currency = 'BDT'): string {
  const num = Number(amount ?? 0);
  const formatted = Number.isFinite(num)
    ? num.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
    : '0';
  return currency === 'BDT' ? `৳${formatted}` : `${currency} ${formatted}`;
}

function formatDateShort(value: string | null | undefined): string {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function toDateInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function expiryBadgeProps(
  state: ExpiryState,
  daysRemaining: number | null,
  isBn: boolean,
): { variant: 'success' | 'warning' | 'destructive' | 'secondary'; label: string } {
  switch (state) {
    case 'EXPIRED':
      return {
        variant: 'destructive',
        label:
          daysRemaining !== null && daysRemaining < 0
            ? isBn
              ? `${Math.abs(daysRemaining)} দিন আগে মেয়াদোত্তীর্ণ`
              : `Expired ${Math.abs(daysRemaining)}d ago`
            : isBn
              ? 'মেয়াদোত্তীর্ণ'
              : 'Expired',
      };
    case 'EXPIRING_SOON':
      return {
        variant: 'warning',
        label:
          daysRemaining !== null
            ? isBn
              ? `${daysRemaining} দিন বাকি`
              : `${daysRemaining}d left`
            : isBn
              ? 'শীঘ্রই মেয়াদ শেষ'
              : 'Expiring soon',
      };
    case 'ACTIVE':
      return {
        variant: 'success',
        label:
          daysRemaining !== null
            ? isBn
              ? `${daysRemaining} দিন সক্রিয়`
              : `${daysRemaining}d left`
            : isBn
              ? 'সক্রিয়'
              : 'Active',
      };
    case 'LIFETIME':
      return {
        variant: 'secondary',
        label: isBn ? 'সীমাহীন মেয়াদ' : 'Lifetime',
      };
    case 'NO_PLAN':
    default:
      return {
        variant: 'warning',
        label: isBn ? 'প্ল্যান নেই' : 'No Plan',
      };
  }
}

function institutionStatusVariant(
  status: PlatformInstitutionSummary['status'],
): 'success' | 'warning' | 'destructive' {
  if (status === 'ACTIVE') return 'success';
  if (status === 'PENDING') return 'warning';
  return 'destructive';
}

export function PlatformAdminWorkflow() {
  const { locale } = useI18n();
  const { isPlatformAdmin, user } = useSession();
  const isBn = locale === 'bn';

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [overview, setOverview] = useState<PlatformOverviewResponse | null>(null);
  const [institutions, setInstitutions] = useState<PlatformInstitutionSummary[]>([]);
  const [plans, setPlans] = useState<PlatformPlanRecord[]>([]);
  const [payments, setPayments] = useState<PlatformPaymentRecord[]>([]);
  const [paymentsTotalPaid, setPaymentsTotalPaid] = useState('0.00');
  const [users, setUsers] = useState<PlatformUserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditLogRecord[]>([]);

  // Filters
  const [instSearch, setInstSearch] = useState('');
  const [instTypeFilter, setInstTypeFilter] = useState('');
  const [instStatusFilter, setInstStatusFilter] = useState('');
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>('ALL');

  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');

  const [userSearch, setUserSearch] = useState('');
  const [userStaffOnly, setUserStaffOnly] = useState(false);

  const [auditSearch, setAuditSearch] = useState('');

  // Renew Modal
  const [renewTarget, setRenewTarget] = useState<PlatformInstitutionSummary | null>(null);
  const [renewForm, setRenewForm] = useState({
    mode: 'days' as 'days' | 'custom',
    durationDays: '30',
    customDate: '',
    planId: '',
    recordPayment: true,
    paymentAmount: '',
    paymentMethod: 'bKash',
    reactivateInstitution: true,
    note: '',
  });
  const [isRenewSaving, setIsRenewSaving] = useState(false);

  // Expiry / Control Modal
  const [controlTarget, setControlTarget] = useState<PlatformInstitutionSummary | null>(null);
  const [controlForm, setControlForm] = useState({
    status: 'ACTIVE' as 'ACTIVE' | 'SUSPENDED' | 'PENDING',
    effectiveToDate: '',
    clearExpiry: false,
    note: '',
  });
  const [isControlSaving, setIsControlSaving] = useState(false);

  // Assignment History Modal
  const [historyTarget, setHistoryTarget] = useState<PlatformInstitutionSummary | null>(null);
  const [historyRows, setHistoryRows] = useState<PlatformPlanAssignmentRecord[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  // Plan Create/Edit Modal
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlatformPlanRecord | null>(null);
  const [planForm, setPlanForm] = useState({
    code: '',
    name: '',
    institution_type: 'SCHOOL' as 'SCHOOL' | 'COACHING_CENTER',
    price_amount: '1500',
    student_limit: '250',
    unlimited_students: false,
    is_active: true,
  });
  const [isPlanSaving, setIsPlanSaving] = useState(false);

  // Manual Payment Modal
  const [manualPayOpen, setManualPayOpen] = useState(false);
  const [manualPayForm, setManualPayForm] = useState({
    institutionId: '',
    planId: '',
    amount: '',
    provider: 'bkash',
    extendDays: '30',
    note: '',
  });
  const [isManualPaySaving, setIsManualPaySaving] = useState(false);

  // User Pin Reset & Delete Modal
  const [pinTarget, setPinTarget] = useState<PlatformUserRecord | null>(null);
  const [newPinValue, setNewPinValue] = useState('');
  const [isPinSaving, setIsPinSaving] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<PlatformUserRecord | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setActionError(null);
    window.setTimeout(() => setToastMessage(null), 5000);
  }, []);

  const showErr = useCallback(
    (err: unknown, fallback: string) => {
      const msg = getApiErrorMessage(err, isBn ? 'bn' : 'en', fallback);
      setActionError(msg);
    },
    [isBn],
  );

  const applyCorePayload = useCallback(
    (
      ov: PlatformOverviewResponse,
      instRes: { results: PlatformInstitutionSummary[] },
      planRes: { results: PlatformPlanRecord[] },
      payRes: { results: PlatformPaymentRecord[]; total_paid_filtered: string },
      userRes: { results: PlatformUserRecord[] },
      auditRes: { results: PlatformAuditLogRecord[] },
    ) => {
      setLoadError(null);
      setOverview(ov);
      setInstitutions(instRes.results);
      setPlans(planRes.results);
      setPayments(payRes.results);
      setPaymentsTotalPaid(payRes.total_paid_filtered);
      setUsers(userRes.results);
      setAuditLogs(auditRes.results);
    },
    [],
  );

  const loadCoreData = useCallback(async () => {
    try {
      const [ov, instRes, planRes, payRes, userRes, auditRes] = await Promise.all([
        platformService.getOverview(),
        platformService.getInstitutions({ limit: 100 }),
        platformService.getPlans({ limit: 100 }),
        platformService.getPayments({ limit: 100 }),
        platformService.getUsers({ limit: 100 }),
        platformService.getAuditLogs({ limit: 60 }),
      ]);
      applyCorePayload(ov, instRes, planRes, payRes, userRes, auditRes);
    } catch (err) {
      setLoadError(
        getApiErrorMessage(
          err,
          isBn ? 'bn' : 'en',
          isBn ? 'প্ল্যাটফর্ম ডেটা লোড করা যায়নি।' : 'Failed to load platform control data.',
        ),
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [applyCorePayload, isBn]);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const [ov, instRes, planRes, payRes, userRes, auditRes] = await Promise.all([
          platformService.getOverview(),
          platformService.getInstitutions({ limit: 100 }),
          platformService.getPlans({ limit: 100 }),
          platformService.getPayments({ limit: 100 }),
          platformService.getUsers({ limit: 100 }),
          platformService.getAuditLogs({ limit: 60 }),
        ]);
        if (!ignore) {
          applyCorePayload(ov, instRes, planRes, payRes, userRes, auditRes);
        }
      } catch (err) {
        if (!ignore) {
          setLoadError(
            getApiErrorMessage(
              err,
              isBn ? 'bn' : 'en',
              isBn ? 'প্ল্যাটফর্ম ডেটা লোড করা যায়নি।' : 'Failed to load platform control data.',
            ),
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    }
    void init();
    return () => {
      ignore = true;
    };
  }, [applyCorePayload, isBn]);

  const handleRefreshAll = () => {
    setIsRefreshing(true);
    void loadCoreData();
  };

  // Filtered lists
  const filteredInstitutions = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    return institutions.filter((inst) => {
      if (instTypeFilter && inst.institution_type !== instTypeFilter) return false;
      if (instStatusFilter && inst.status !== instStatusFilter) return false;
      if (expiryFilter === 'expired' && inst.expiry_state !== 'EXPIRED') return false;
      if (expiryFilter === 'expiring_soon' && inst.expiry_state !== 'EXPIRING_SOON') return false;
      if (
        expiryFilter === 'active' &&
        inst.expiry_state !== 'ACTIVE' &&
        inst.expiry_state !== 'LIFETIME'
      ) {
        return false;
      }
      if (expiryFilter === 'no_plan' && inst.expiry_state !== 'NO_PLAN') return false;
      if (!q) return true;
      return (
        inst.name.toLowerCase().includes(q) ||
        inst.code.toLowerCase().includes(q) ||
        (inst.contact_phone || '').toLowerCase().includes(q) ||
        (inst.current_plan?.name || '').toLowerCase().includes(q)
      );
    });
  }, [institutions, instSearch, instTypeFilter, instStatusFilter, expiryFilter]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (paymentStatusFilter && p.status !== paymentStatusFilter) return false;
      if (!q) return true;
      return (
        p.provider_reference.toLowerCase().includes(q) ||
        p.institution_name.toLowerCase().includes(q) ||
        p.institution_code.toLowerCase().includes(q) ||
        p.plan_name.toLowerCase().includes(q)
      );
    });
  }, [payments, paymentSearch, paymentStatusFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userStaffOnly && !u.is_staff && !u.is_superuser) return false;
      if (!q) return true;
      return (
        u.phone_number.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.memberships.some((m) => m.institution_name.toLowerCase().includes(q))
      );
    });
  }, [users, userSearch, userStaffOnly]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.action_code.toLowerCase().includes(q) ||
        log.entity_type.toLowerCase().includes(q) ||
        log.actor_label.toLowerCase().includes(q) ||
        (log.institution_name || '').toLowerCase().includes(q),
    );
  }, [auditLogs, auditSearch]);

  // Open Renew Modal
  const openRenewModal = (inst: PlatformInstitutionSummary) => {
    const compatiblePlans = plans.filter(
      (p) => p.is_active && p.institution_type === inst.institution_type,
    );
    const defaultPlanId = inst.current_plan?.id || compatiblePlans[0]?.id || '';
    const defaultPrice =
      inst.current_plan?.price_amount ||
      compatiblePlans.find((p) => p.id === defaultPlanId)?.price_amount ||
      '0';

    setRenewTarget(inst);
    setRenewForm({
      mode: 'days',
      durationDays: '30',
      customDate: '',
      planId: defaultPlanId,
      recordPayment: Number(defaultPrice) > 0,
      paymentAmount: defaultPrice,
      paymentMethod: 'bKash',
      reactivateInstitution: true,
      note: '',
    });
    setActionError(null);
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTarget) return;
    setIsRenewSaving(true);
    setActionError(null);
    try {
      const payload: Parameters<typeof platformService.renewInstitution>[1] = {
        plan_id: renewForm.planId || undefined,
        record_payment: renewForm.recordPayment,
        payment_amount: renewForm.recordPayment ? renewForm.paymentAmount || '0' : undefined,
        payment_method: renewForm.paymentMethod,
        reactivate_institution: renewForm.reactivateInstitution,
        note: renewForm.note,
      };
      if (renewForm.mode === 'custom' && renewForm.customDate) {
        payload.effective_to = new Date(`${renewForm.customDate}T23:59:59Z`).toISOString();
      } else {
        payload.duration_days = Math.max(1, Number(renewForm.durationDays) || 30);
      }

      await platformService.renewInstitution(renewTarget.id, payload);
      setRenewTarget(null);
      await loadCoreData();
      showToast(
        isBn
          ? `${renewTarget.name} এর সাবস্ক্রিপশন নবায়ন সম্পন্ন হয়েছে।`
          : `Subscription renewed for ${renewTarget.name}.`,
      );
    } catch (err) {
      showErr(err, isBn ? 'সাবস্ক্রিপশন নবায়ন ব্যর্থ হয়েছে।' : 'Failed to renew subscription.');
    } finally {
      setIsRenewSaving(false);
    }
  };

  // Open Control / Expiry Modal
  const openControlModal = (inst: PlatformInstitutionSummary) => {
    setControlTarget(inst);
    setControlForm({
      status: inst.status,
      effectiveToDate: toDateInputValue(inst.effective_to),
      clearExpiry: inst.effective_to === null && inst.current_plan !== null,
      note: '',
    });
    setActionError(null);
  };

  const handleControlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!controlTarget) return;
    setIsControlSaving(true);
    setActionError(null);
    try {
      const payload: Parameters<typeof platformService.controlInstitution>[1] = {
        status: controlForm.status,
        note: controlForm.note,
      };
      if (controlTarget.current_plan) {
        if (controlForm.clearExpiry) {
          payload.clear_expiry = true;
        } else if (controlForm.effectiveToDate) {
          payload.effective_to = new Date(`${controlForm.effectiveToDate}T23:59:59Z`).toISOString();
        }
      }
      await platformService.controlInstitution(controlTarget.id, payload);
      setControlTarget(null);
      await loadCoreData();
      showToast(
        isBn
          ? `${controlTarget.name} এর সেটিংস হালনাগাদ হয়েছে।`
          : `Updated settings for ${controlTarget.name}.`,
      );
    } catch (err) {
      showErr(err, isBn ? 'আপডেট করা যায়নি।' : 'Failed to update institution.');
    } finally {
      setIsControlSaving(false);
    }
  };

  const openHistoryModal = async (inst: PlatformInstitutionSummary) => {
    setHistoryTarget(inst);
    setHistoryRows([]);
    setIsHistoryLoading(true);
    try {
      const res = await platformService.getInstitutionAssignments(inst.id);
      setHistoryRows(res.results);
    } catch (err) {
      showErr(err, 'Failed to load plan history.');
    } finally {
      setIsHistoryLoading(false);
    }
  };

  // Plan Create / Edit
  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlanForm({
      code: '',
      name: '',
      institution_type: 'SCHOOL',
      price_amount: '1500',
      student_limit: '250',
      unlimited_students: false,
      is_active: true,
    });
    setPlanDialogOpen(true);
  };

  const openEditPlan = (plan: PlatformPlanRecord) => {
    setEditingPlan(plan);
    setPlanForm({
      code: plan.code,
      name: plan.name,
      institution_type: plan.institution_type,
      price_amount: plan.price_amount,
      student_limit: plan.student_limit !== null ? String(plan.student_limit) : '',
      unlimited_students: plan.unlimited_students,
      is_active: plan.is_active,
    });
    setPlanDialogOpen(true);
  };

  const handlePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPlanSaving(true);
    setActionError(null);
    try {
      const studentLimit = planForm.unlimited_students
        ? null
        : planForm.student_limit.trim()
          ? Number(planForm.student_limit)
          : null;

      if (editingPlan) {
        await platformService.updatePlan(editingPlan.id, {
          name: planForm.name.trim(),
          price_amount: planForm.price_amount,
          student_limit: studentLimit,
          unlimited_students: planForm.unlimited_students,
          is_active: planForm.is_active,
        });
      } else {
        await platformService.createPlan({
          code: planForm.code.trim().toUpperCase(),
          name: planForm.name.trim(),
          institution_type: planForm.institution_type,
          price_amount: planForm.price_amount,
          student_limit: studentLimit,
          unlimited_students: planForm.unlimited_students,
          is_active: planForm.is_active,
        });
      }
      setPlanDialogOpen(false);
      await loadCoreData();
      showToast(
        isBn
          ? editingPlan
            ? 'প্ল্যান আপডেট হয়েছে।'
            : 'নতুন প্ল্যান তৈরি হয়েছে।'
          : editingPlan
            ? 'Plan updated.'
            : 'Plan created.',
      );
    } catch (err) {
      showErr(err, isBn ? 'প্ল্যান সংরক্ষণ করা যায়নি।' : 'Could not save plan.');
    } finally {
      setIsPlanSaving(false);
    }
  };

  // Manual Payment Submit
  const openManualPayment = () => {
    const firstInst = institutions[0];
    const firstPlan = plans.find((p) => p.is_active) || plans[0];
    setManualPayForm({
      institutionId: firstInst ? String(firstInst.id) : '',
      planId: firstInst?.current_plan?.id || firstPlan?.id || '',
      amount: firstInst?.current_plan?.price_amount || firstPlan?.price_amount || '1500',
      provider: 'bkash',
      extendDays: '30',
      note: '',
    });
    setManualPayOpen(true);
  };

  const handleManualPaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPayForm.institutionId) return;
    setIsManualPaySaving(true);
    setActionError(null);
    try {
      await platformService.recordManualPayment({
        institution_id: Number(manualPayForm.institutionId),
        plan_id: manualPayForm.planId || undefined,
        amount: manualPayForm.amount || undefined,
        provider: manualPayForm.provider,
        mark_paid: true,
        extend_days: manualPayForm.extendDays ? Number(manualPayForm.extendDays) : undefined,
        note: manualPayForm.note,
      });
      setManualPayOpen(false);
      await loadCoreData();
      showToast(isBn ? 'পেমেন্ট ও আয় রেকর্ড করা হয়েছে।' : 'Payment recorded & added to income.');
    } catch (err) {
      showErr(err, isBn ? 'পেমেন্ট রেকর্ড করা যায়নি।' : 'Failed to record payment.');
    } finally {
      setIsManualPaySaving(false);
    }
  };

  const handleMarkPaid = async (payment: PlatformPaymentRecord) => {
    try {
      await platformService.markPaymentPaid(payment.id, 30);
      await loadCoreData();
      showToast(
        isBn
          ? `${payment.provider_reference} পেমেন্ট নিশ্চিত এবং ৩০ দিন মেয়াদ যুক্ত হয়েছে।`
          : `Marked ${payment.provider_reference} paid & extended 30 days.`,
      );
    } catch (err) {
      showErr(err, 'Could not mark payment paid.');
    }
  };

  // User Actions
  const handleToggleUserActive = async (target: PlatformUserRecord) => {
    try {
      await platformService.updateUser(target.id, { is_active: !target.is_active });
      await loadCoreData();
      showToast(
        isBn
          ? `${target.phone_number} স্ট্যাটাস পরিবর্তন হয়েছে।`
          : `Updated status for ${target.phone_number}.`,
      );
    } catch (err) {
      showErr(err, 'Failed to update user.');
    }
  };

  const handleResetPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTarget) return;
    setIsPinSaving(true);
    setActionError(null);
    try {
      await platformService.updateUser(pinTarget.id, { new_pin: newPinValue.trim() });
      setPinTarget(null);
      setNewPinValue('');
      showToast(
        isBn
          ? `${pinTarget.phone_number} এর নতুন পিন সেট হয়েছে।`
          : `PIN updated for ${pinTarget.phone_number}.`,
      );
    } catch (err) {
      showErr(err, isBn ? 'পিন পরিবর্তন ব্যর্থ।' : 'Failed to reset PIN.');
    } finally {
      setIsPinSaving(false);
    }
  };

  const handleForceDeleteUser = async () => {
    if (!deleteUserTarget) return;
    setIsDeletingUser(true);
    try {
      await platformService.forceDeleteUser(deleteUserTarget.id);
      const removedPhone = deleteUserTarget.phone_number;
      setDeleteUserTarget(null);
      await loadCoreData();
      showToast(
        isBn
          ? `ব্যবহারকারী ${removedPhone} স্থায়ীভাবে মুছে ফেলা হয়েছে।`
          : `User ${removedPhone} permanently deleted.`,
      );
    } catch (err) {
      showErr(err, 'Could not delete user.');
    } finally {
      setIsDeletingUser(false);
    }
  };

  if (!isPlatformAdmin) {
    return (
      <div
        role="alert"
        className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
      >
        <AlertCircle className="h-5 w-5 shrink-0" />
        <span>
          {isBn
            ? 'এই প্ল্যাটফর্ম অ্যাডমিন ড্যাশবোর্ডটি কেবল সুপারইউজার বা প্ল্যাটফর্ম স্টাফদের জন্য সংরক্ষিত।'
            : 'This Platform Admin control center is restricted to superuser / staff accounts.'}
        </span>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          <span>{isBn ? 'প্ল্যাটফর্ম তথ্য লোড হচ্ছে...' : 'Loading platform control data...'}</span>
        </div>
      </div>
    );
  }

  const maxTrendValue = Math.max(
    1,
    ...(overview?.income.monthly_trend.map((m) => Number(m.total) || 0) ?? [1]),
  );

  const tabItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'overview',
      label: isBn ? 'আয় ও ওভারভিউ' : 'Overview & Income',
      icon: <TrendingUp className="h-4 w-4" />,
    },
    {
      id: 'institutions',
      label: isBn
        ? `প্রতিষ্ঠান ও মেয়াদ (${institutions.length})`
        : `Institutions & Expiry (${institutions.length})`,
      icon: <Building2 className="h-4 w-4" />,
    },
    {
      id: 'plans',
      label: isBn ? `প্ল্যান (${plans.length})` : `Plans (${plans.length})`,
      icon: <Layers className="h-4 w-4" />,
    },
    {
      id: 'payments',
      label: isBn ? 'পেমেন্ট ও আয়' : 'Payments',
      icon: <CreditCard className="h-4 w-4" />,
    },
    {
      id: 'users',
      label: isBn ? `ব্যবহারকারী (${users.length})` : `Users (${users.length})`,
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: 'audit',
      label: isBn ? 'অডিট লগ' : 'Recent Actions',
      icon: <ScrollText className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isBn ? 'আমার স্কুল প্ল্যাটফর্ম অ্যাডমিন' : 'Amar School Platform Control'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'আয়, প্রতিষ্ঠানের মেয়াদ, নবায়ন, প্ল্যান এবং ব্যবহারকারী ব্যবস্থাপনা'
                : 'Revenue, institution subscriptions, expiry & renewals, plans, and users'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="gap-1.5"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </Button>
          <a
            href="/admin/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span>{isBn ? 'ড্যাঙ্গো অ্যাডমিন' : 'Classic Django Admin'}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Feedback banners */}
      {toastMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
      {(loadError || actionError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError || loadError}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label={isBn ? 'প্ল্যাটফর্ম অ্যাডমিন বিভাগ' : 'Platform Admin Sections'}
        className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100/70 p-1.5 dark:border-slate-800 dark:bg-slate-900/70"
      >
        {tabItems.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & INCOME */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-6">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>
                  {isBn ? 'মোট অর্জিত আয়' : 'Total Income Collected'}
                </CardDescription>
                <CardTitle className="flex items-center justify-between text-2xl text-emerald-700 dark:text-emerald-300">
                  <span>{formatMoney(overview.income.total_revenue)}</span>
                  <Banknote className="h-5 w-5 text-emerald-500" />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>{isBn ? 'চলতি মাস' : 'This month'}</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {formatMoney(overview.income.this_month_revenue)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{isBn ? 'বকেয়া / অপেক্ষমান' : 'Pending verification'}</span>
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    {formatMoney(overview.income.pending_amount)} ({overview.income.pending_count})
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{isBn ? 'প্রতিষ্ঠানসমূহ' : 'Institutions'}</CardDescription>
                <CardTitle className="flex items-center justify-between text-2xl">
                  <span>{overview.institutions.total}</span>
                  <Building2 className="h-5 w-5 text-sky-500" />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>{isBn ? 'সক্রিয়' : 'Active'}</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {overview.institutions.active}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{isBn ? 'স্থগিত / অপেক্ষমান' : 'Suspended / Pending'}</span>
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {overview.institutions.suspended} / {overview.institutions.pending}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>
                  {isBn ? 'সাবস্ক্রিপশন মেয়াদ' : 'Subscription Expiry'}
                </CardDescription>
                <CardTitle className="flex items-center justify-between text-2xl">
                  <span>
                    {overview.institutions.expired_subscriptions +
                      overview.institutions.expiring_soon_count}
                  </span>
                  <CalendarClock className="h-5 w-5 text-amber-500" />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>{isBn ? 'মেয়াদোত্তীর্ণ' : 'Expired'}</span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    {overview.institutions.expired_subscriptions}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{isBn ? '৭ দিনের মধ্যে শেষ' : 'Expiring ≤ 7 days'}</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    {overview.institutions.expiring_soon_count}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>
                  {isBn ? 'ব্যবহারকারী ও শিক্ষার্থী' : 'Users & Students'}
                </CardDescription>
                <CardTitle className="flex items-center justify-between text-2xl">
                  <span>{overview.users.total_users}</span>
                  <Users className="h-5 w-5 text-indigo-500" />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>{isBn ? 'মোট শিক্ষার্থী' : 'Total Students'}</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {overview.users.total_students}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{isBn ? 'শিক্ষক ও প্রধান' : 'Teachers & Heads'}</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {overview.users.total_teachers}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Two-column Action + Income Trend */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Attention Queue (Expiring / Expired Schools) */}
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="text-base">
                    {isBn ? 'মেয়াদ শেষ / নবায়ন প্রয়োজন' : 'Expiring & Expired Subscriptions'}
                  </CardTitle>
                  <CardDescription>
                    {isBn
                      ? 'দ্রুত নবায়ন করতে প্রতিষ্ঠানের পাশে Renew বাটনে ক্লিক করুন'
                      : 'Next 14 days & already expired — renew in one click'}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setExpiryFilter('ALL');
                    setActiveTab('institutions');
                  }}
                >
                  {isBn ? 'সব দেখুন' : 'View All'}
                </Button>
              </CardHeader>
              <CardContent>
                {overview.attention_institutions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {isBn
                      ? 'এই মুহূর্তে কোনো প্রতিষ্ঠানের মেয়াদ শেষ বা আসন্ন নেই।'
                      : 'All active subscriptions are healthy — none expired or expiring within 14 days.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {overview.attention_institutions.map((inst) => {
                      const badge = expiryBadgeProps(inst.expiry_state, inst.days_remaining, isBn);
                      return (
                        <div
                          key={inst.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {inst.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {inst.current_plan?.name || (isBn ? 'প্ল্যান নেই' : 'No plan')} ·{' '}
                              {isBn ? 'মেয়াদ' : 'Expires'}: {formatDateShort(inst.effective_to)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={badge.variant} size="sm">
                              {badge.label}
                            </Badge>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={() => openRenewModal(inst)}
                            >
                              {isBn ? 'নবায়ন' : 'Renew'}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Monthly Revenue & Recent Payments */}
            <div className="space-y-6 lg:col-span-5">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    {isBn ? 'মাসভিত্তিক আয়' : 'Monthly Income Trend'}
                  </CardTitle>
                  <CardDescription>
                    {isBn ? 'গত ৬ মাসের প্রাপ্ত পেমেন্ট' : 'Collected subscription revenue by month'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {overview.income.monthly_trend.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'এখনো কোনো পেমেন্ট রেকর্ড নেই।' : 'No paid transactions yet.'}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {overview.income.monthly_trend.map((pt) => {
                        const pct = Math.max(
                          8,
                          Math.round((Number(pt.total) / maxTrendValue) * 100),
                        );
                        return (
                          <div key={pt.month} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium text-slate-700 dark:text-slate-200">
                                {pt.label} ({pt.count})
                              </span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                {formatMoney(pt.total)}
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <CardTitle className="text-base">
                    {isBn ? 'সাম্প্রতিক পেমেন্ট' : 'Recent Payments'}
                  </CardTitle>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab('payments')}
                  >
                    {isBn ? 'সব' : 'All'}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {overview.recent_payments.slice(0, 5).map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {p.institution_name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {p.plan_name} · {p.provider.toUpperCase()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatMoney(p.amount, p.currency_code)}
                        </p>
                        <Badge
                          size="sm"
                          variant={
                            p.status === 'PAID'
                              ? 'success'
                              : p.status === 'PENDING'
                                ? 'warning'
                                : 'destructive'
                          }
                        >
                          {p.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                  {overview.recent_payments.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'কোনো লেনদেন পাওয়া যায়নি।' : 'No recent transactions.'}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INSTITUTIONS & SUBSCRIPTION EXPIRY MANAGEMENT */}
      {activeTab === 'institutions' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">
                  {isBn ? 'প্রতিষ্ঠান, মেয়াদ ও নবায়ন' : 'Institutions & Subscription Expiry'}
                </CardTitle>
                <CardDescription>
                  {isBn
                    ? 'স্কুল ও কোচিং সেন্টারের সক্রিয় প্ল্যান, মেয়াদ শেষের তারিখ ও দ্রুত নবায়ন'
                    : 'Manage active plans, expiry dates, renewals, and institution status'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL', label: isBn ? 'সব' : 'All' },
                    { id: 'expiring_soon', label: isBn ? 'শীঘ্রই শেষ (≤৭ দিন)' : 'Expiring ≤7d' },
                    { id: 'expired', label: isBn ? 'মেয়াদোত্তীর্ণ' : 'Expired' },
                    { id: 'active', label: isBn ? 'সক্রিয় মেয়াদ' : 'Active' },
                    { id: 'no_plan', label: isBn ? 'প্ল্যান নেই' : 'No Plan' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setExpiryFilter(chip.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      expiryFilter === chip.id
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="search"
                  aria-label={isBn ? 'প্রতিষ্ঠান খুঁজুন' : 'Search institutions'}
                  placeholder={isBn ? 'নাম, কোড বা ফোন দিয়ে খুঁজুন...' : 'Search name, code, phone...'}
                  value={instSearch}
                  onChange={(e) => setInstSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select
                aria-label={isBn ? 'প্রতিষ্ঠানের ধরন' : 'Institution type'}
                value={instTypeFilter}
                onChange={(e) => setInstTypeFilter(e.target.value)}
                options={[
                  { value: '', label: isBn ? 'সকল ধরন' : 'All Types' },
                  { value: 'SCHOOL', label: isBn ? 'বিদ্যালয়' : 'School' },
                  { value: 'COACHING_CENTER', label: isBn ? 'কোচিং সেন্টার' : 'Coaching Center' },
                ]}
              />
              <Select
                aria-label={isBn ? 'অবস্থা ফিল্টার' : 'Status filter'}
                value={instStatusFilter}
                onChange={(e) => setInstStatusFilter(e.target.value)}
                options={[
                  { value: '', label: isBn ? 'সকল অবস্থা' : 'All Statuses' },
                  { value: 'ACTIVE', label: 'ACTIVE' },
                  { value: 'PENDING', label: 'PENDING' },
                  { value: 'SUSPENDED', label: 'SUSPENDED' },
                ]}
              />
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {filteredInstitutions.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {isBn ? 'কোনো প্রতিষ্ঠান পাওয়া যায়নি।' : 'No matching institutions found.'}
              </p>
            ) : (
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3">{isBn ? 'প্রতিষ্ঠান' : 'Institution'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'সক্রিয় প্ল্যান' : 'Plan'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'শিক্ষার্থী' : 'Students'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'মেয়াদোত্তীর্ণ তারিখ' : 'Expiry Date'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'মোট আয়' : 'Total Paid'}</th>
                    <th className="py-2.5 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredInstitutions.map((inst) => {
                    const expBadge = expiryBadgeProps(inst.expiry_state, inst.days_remaining, isBn);
                    return (
                      <tr key={inst.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {inst.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            <code>{inst.code}</code> ·{' '}
                            {inst.institution_type === 'SCHOOL'
                              ? isBn
                                ? 'স্কুল'
                                : 'School'
                              : isBn
                                ? 'কোচিং'
                                : 'Coaching'}
                            {inst.contact_phone ? ` · ${inst.contact_phone}` : ''}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <Badge size="sm" variant={institutionStatusVariant(inst.status)}>
                            {inst.status}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3">
                          {inst.current_plan ? (
                            <div>
                              <div className="font-medium text-slate-800 dark:text-slate-200">
                                {inst.current_plan.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatMoney(
                                  inst.current_plan.price_amount,
                                  inst.current_plan.currency_code,
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">
                          {inst.student_count} /{' '}
                          {inst.current_plan?.unlimited_students
                            ? '∞'
                            : (inst.current_plan?.student_limit ?? '—')}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="space-y-1">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {inst.effective_to
                                ? formatDateShort(inst.effective_to)
                                : inst.current_plan
                                  ? isBn
                                    ? 'সীমাহীন'
                                    : 'No expiry'
                                  : '—'}
                            </div>
                            <Badge size="sm" variant={expBadge.variant}>
                              {expBadge.label}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-emerald-700 dark:text-emerald-300">
                          {formatMoney(inst.total_paid)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={() => openRenewModal(inst)}
                            >
                              {isBn ? 'নবায়ন' : 'Renew'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openControlModal(inst)}
                            >
                              {isBn ? 'নিয়ন্ত্রণ' : 'Expiry / Status'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-label={`${isBn ? 'ইতিহাস' : 'History'} ${inst.name}`}
                              onClick={() => openHistoryModal(inst)}
                            >
                              <History className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 3: PLANS & PRICING */}
      {activeTab === 'plans' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                {isBn ? 'সাবস্ক্রিপশন প্ল্যান ও মূল্য' : 'Subscription Plans & Pricing'}
              </CardTitle>
              <CardDescription>
                {isBn
                  ? 'স্কুল ও কোচিং সেন্টারের জন্য প্যাকেজ তৈরি বা মূল্য পরিবর্তন করুন'
                  : 'Create and edit school or coaching packages and student limits'}
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="primary"
              className="gap-1.5"
              onClick={openCreatePlan}
            >
              <Plus className="h-4 w-4" />
              <span>{isBn ? 'নতুন প্ল্যান' : 'New Plan'}</span>
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-900/40"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {plan.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        <code>{plan.code}</code> · {plan.institution_type}
                      </p>
                    </div>
                    <Badge size="sm" variant={plan.is_active ? 'success' : 'secondary'}>
                      {plan.is_active ? (isBn ? 'সক্রিয়' : 'Active') : isBn ? 'নিষ্ক্রিয়' : 'Inactive'}
                    </Badge>
                  </div>
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                    {formatMoney(plan.price_amount, plan.currency_code)}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isBn ? 'শিক্ষার্থী সীমা:' : 'Student limit:'}{' '}
                    <strong>
                      {plan.unlimited_students
                        ? isBn
                          ? 'সীমাহীন'
                          : 'Unlimited'
                        : (plan.student_limit ?? (isBn ? 'অনির্ধারিত' : 'Unset'))}
                    </strong>
                  </p>
                </div>
                <div className="mt-4 flex justify-end border-t border-slate-200 pt-3 dark:border-slate-800">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openEditPlan(plan)}
                  >
                    {isBn ? 'সম্পাদনা' : 'Edit Plan'}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: INCOME & PAYMENTS */}
      {activeTab === 'payments' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">
                  {isBn ? 'আয় ও পেমেন্ট লেনদেন' : 'Income & Payment Transactions'}
                </CardTitle>
                <CardDescription>
                  {isBn
                    ? `ফিল্টারকৃত অর্জিত আয়: ${formatMoney(paymentsTotalPaid)}`
                    : `Collected paid income (filtered): ${formatMoney(paymentsTotalPaid)}`}
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                className="gap-1.5"
                onClick={openManualPayment}
              >
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'ম্যানুয়াল পেমেন্ট যোগ' : 'Record Payment'}</span>
              </Button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="search"
                  aria-label={isBn ? 'পেমেন্ট খুঁজুন' : 'Search payments'}
                  placeholder={
                    isBn ? 'রেফারেন্স, প্রতিষ্ঠান বা প্ল্যান...' : 'Reference, institution, plan...'
                  }
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select
                aria-label={isBn ? 'পেমেন্ট অবস্থা' : 'Payment status'}
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                options={[
                  { value: '', label: isBn ? 'সকল অবস্থা' : 'All Statuses' },
                  { value: 'PAID', label: 'PAID' },
                  { value: 'PENDING', label: 'PENDING' },
                  { value: 'FAILED', label: 'FAILED' },
                ]}
              />
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {filteredPayments.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {isBn ? 'কোনো পেমেন্ট লেনদেন নেই।' : 'No payment transactions found.'}
              </p>
            ) : (
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3">{isBn ? 'তারিখ' : 'Date'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'প্রতিষ্ঠান' : 'Institution'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'প্ল্যান' : 'Plan'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'মাধ্যম ও রেফারেন্স' : 'Method & Ref'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'পরিমাণ' : 'Amount'}</th>
                    <th className="py-2.5 pr-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-2.5 text-right">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                        {formatDateShort(p.paid_at || p.created_at)}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        {p.institution_name}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">
                        {p.plan_name}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold uppercase">{p.provider}</span> ·{' '}
                        <code className="text-[11px] text-slate-500">{p.provider_reference}</code>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(p.amount, p.currency_code)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          size="sm"
                          variant={
                            p.status === 'PAID'
                              ? 'success'
                              : p.status === 'PENDING'
                                ? 'warning'
                                : 'destructive'
                          }
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        {p.status === 'PENDING' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={() => handleMarkPaid(p)}
                          >
                            {isBn ? 'পরিশোধিত নিশ্চিত (+৩০ দিন)' : 'Mark Paid (+30d)'}
                          </Button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 5: USERS & ACCESS */}
      {activeTab === 'users' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">
                  {isBn ? 'সকল ব্যবহারকারী ও অ্যাক্সেস' : 'Platform Users & Account Control'}
                </CardTitle>
                <CardDescription>
                  {isBn
                    ? 'মোবাইল নম্বর খুঁজুন, পিন রিসেট করুন, সক্রিয়/স্থগিত করুন অথবা টেস্ট অ্যাকাউন্ট মুছুন'
                    : 'Search users, toggle status, reset PIN, or safely delete test accounts'}
                </CardDescription>
              </div>
              <Checkbox
                id="platform-staff-only"
                label={isBn ? 'শুধু স্টাফ / সুপারইউজার' : 'Staff / Superusers only'}
                checked={userStaffOnly}
                onChange={(e) => setUserStaffOnly(e.target.checked)}
              />
            </div>
            <div className="relative mt-3 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                aria-label={isBn ? 'ব্যবহারকারী খুঁজুন' : 'Search users'}
                placeholder={isBn ? 'নাম, মোবাইল বা প্রতিষ্ঠান...' : 'Search phone, name, school...'}
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-3">{isBn ? 'ব্যবহারকারী' : 'User'}</th>
                  <th className="py-2.5 pr-3">{isBn ? 'প্রতিষ্ঠান ও ভূমিকা' : 'Memberships'}</th>
                  <th className="py-2.5 pr-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                  <th className="py-2.5 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredUsers.map((u) => {
                  const isSelf = String(u.id) === user.id;
                  return (
                    <tr key={u.id}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                          <span>{u.name || '—'}</span>
                          {u.is_superuser && (
                            <Badge size="sm" variant="success">
                              Superuser
                            </Badge>
                          )}
                          {!u.is_superuser && u.is_staff && (
                            <Badge size="sm" variant="secondary">
                              Staff
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">{u.phone_number}</div>
                      </td>
                      <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                        {u.memberships.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          u.memberships.map((m) => `${m.institution_name} (${m.role})`).join(', ')
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <Badge size="sm" variant={u.is_active ? 'success' : 'destructive'}>
                          {u.is_active ? u.status : 'SUSPENDED'}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPinTarget(u);
                              setNewPinValue('');
                            }}
                            className="gap-1"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>{isBn ? 'পিন' : 'PIN'}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isSelf}
                            onClick={() => handleToggleUserActive(u)}
                          >
                            {u.is_active
                              ? isBn
                                ? 'স্থগিত'
                                : 'Suspend'
                              : isBn
                                ? 'সক্রিয়'
                                : 'Activate'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={isSelf}
                            aria-label={`${isBn ? 'মুছুন' : 'Delete'} ${u.phone_number}`}
                            onClick={() => setDeleteUserTarget(u)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* TAB 6: AUDIT LOG / RECENT ACTIONS */}
      {activeTab === 'audit' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {isBn ? 'সাম্প্রতিক কার্যক্রম (অডিট লগ)' : 'Recent Platform Activity'}
            </CardTitle>
            <div className="relative mt-2 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                aria-label={isBn ? 'অডিট লগ খুঁজুন' : 'Search audit logs'}
                placeholder={
                  isBn ? 'অ্যাকশন, অভিনেতা বা প্রতিষ্ঠান...' : 'Action, actor, or school...'
                }
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3">{isBn ? 'সময়' : 'Time'}</th>
                  <th className="py-2 pr-3">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                  <th className="py-2 pr-3">{isBn ? 'প্রতিষ্ঠান' : 'Institution'}</th>
                  <th className="py-2 pr-3">{isBn ? 'অভিনেতা' : 'Actor'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAuditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 text-slate-500">
                      {new Date(log.occurred_at).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                      {log.action_code}
                    </td>
                    <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">
                      {log.institution_name || 'Platform'}
                    </td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                      {log.actor_label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* MODAL 1: RENEW / EXTEND SUBSCRIPTION */}
      <Dialog open={renewTarget !== null} onOpenChange={(open) => !open && setRenewTarget(null)}>
        <DialogContent onClose={() => setRenewTarget(null)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'সাবস্ক্রিপশন নবায়ন ও মেয়াদ বৃদ্ধি' : 'Renew / Extend Subscription'}
            </DialogTitle>
            <DialogDescription>
              {renewTarget ? `${renewTarget.name} (${renewTarget.code})` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenewSubmit} className="space-y-3">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'প্ল্যান নির্বাচন' : 'Plan'}
              </span>
              <Select
                aria-label={isBn ? 'নবায়ন প্ল্যান' : 'Renewal plan'}
                value={renewForm.planId}
                onChange={(e) => {
                  const chosen = plans.find((p) => p.id === e.target.value);
                  setRenewForm((prev) => ({
                    ...prev,
                    planId: e.target.value,
                    paymentAmount: chosen ? chosen.price_amount : prev.paymentAmount,
                  }));
                }}
                options={plans
                  .filter(
                    (p) =>
                      p.is_active &&
                      (!renewTarget || p.institution_type === renewTarget.institution_type),
                  )
                  .map((p) => ({
                    value: p.id,
                    label: `${p.name} (${formatMoney(p.price_amount, p.currency_code)})`,
                  }))}
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'মেয়াদ বাড়ান' : 'Extension Duration'}
              </span>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {[
                  { days: '30', label: isBn ? '+৩০ দিন (১ মাস)' : '+30 Days' },
                  { days: '90', label: isBn ? '+৯০ দিন (৩ মাস)' : '+90 Days' },
                  { days: '180', label: isBn ? '+১৮০ দিন (৬ মাস)' : '+180 Days' },
                  { days: '365', label: isBn ? '+৩৬৫ দিন (১ বছর)' : '+365 Days' },
                ].map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() =>
                      setRenewForm((prev) => ({ ...prev, mode: 'days', durationDays: preset.days }))
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      renewForm.mode === 'days' && renewForm.durationDays === preset.days
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRenewForm((prev) => ({ ...prev, mode: 'custom' }))}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    renewForm.mode === 'custom'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isBn ? 'নির্দিষ্ট তারিখ' : 'Custom Date'}
                </button>
              </div>
              {renewForm.mode === 'days' ? (
                <Input
                  type="number"
                  min={1}
                  max={3650}
                  aria-label={isBn ? 'দিন সংখ্যা' : 'Duration days'}
                  value={renewForm.durationDays}
                  onChange={(e) =>
                    setRenewForm((prev) => ({ ...prev, durationDays: e.target.value }))
                  }
                />
              ) : (
                <Input
                  type="date"
                  aria-label={isBn ? 'নতুন মেয়াদ তারিখ' : 'Custom expiry date'}
                  value={renewForm.customDate}
                  onChange={(e) =>
                    setRenewForm((prev) => ({ ...prev, customDate: e.target.value }))
                  }
                  required
                />
              )}
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <Checkbox
                id="renew-record-payment"
                label={isBn ? 'আয় হিসাবে পেমেন্ট রেকর্ড করুন' : 'Record income payment transaction'}
                checked={renewForm.recordPayment}
                onChange={(e) =>
                  setRenewForm((prev) => ({ ...prev, recordPayment: e.target.checked }))
                }
              />
              {renewForm.recordPayment && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label={isBn ? 'পেমেন্ট পরিমাণ' : 'Payment amount'}
                    placeholder="Amount (BDT)"
                    value={renewForm.paymentAmount}
                    onChange={(e) =>
                      setRenewForm((prev) => ({ ...prev, paymentAmount: e.target.value }))
                    }
                  />
                  <Select
                    aria-label={isBn ? 'পেমেন্ট মাধ্যম' : 'Payment method'}
                    value={renewForm.paymentMethod}
                    onChange={(e) =>
                      setRenewForm((prev) => ({ ...prev, paymentMethod: e.target.value }))
                    }
                    options={[
                      { value: 'bKash', label: 'bKash' },
                      { value: 'Nagad', label: 'Nagad' },
                      { value: 'Bank', label: 'Bank Transfer' },
                      { value: 'Cash', label: 'Cash' },
                      { value: 'MANUAL', label: 'Manual' },
                    ]}
                  />
                </div>
              )}
            </div>

            <Checkbox
              id="renew-reactivate"
              label={
                isBn
                  ? 'প্রতিষ্ঠান স্থগিত/অপেক্ষমান থাকলে স্বয়ংক্রিয়ভাবে সক্রিয় করুন'
                  : 'Reactivate institution if suspended or pending'
              }
              checked={renewForm.reactivateInstitution}
              onChange={(e) =>
                setRenewForm((prev) => ({ ...prev, reactivateInstitution: e.target.checked }))
              }
            />

            <Input
              aria-label={isBn ? 'নোট' : 'Note'}
              placeholder={isBn ? 'নোট (ঐচ্ছিক)...' : 'Note (optional)...'}
              value={renewForm.note}
              onChange={(e) => setRenewForm((prev) => ({ ...prev, note: e.target.value }))}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setRenewTarget(null)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isRenewSaving}>
                {isRenewSaving
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Renewing...'
                  : isBn
                    ? 'নবায়ন নিশ্চিত করুন'
                    : 'Confirm Renewal'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: INSTITUTION EXPIRY & STATUS CONTROL */}
      <Dialog
        open={controlTarget !== null}
        onOpenChange={(open) => !open && setControlTarget(null)}
      >
        <DialogContent onClose={() => setControlTarget(null)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'প্রতিষ্ঠান ও মেয়াদ নিয়ন্ত্রণ' : 'Institution Status & Expiry Control'}
            </DialogTitle>
            <DialogDescription>{controlTarget?.name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleControlSubmit} className="space-y-3">
            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'প্রতিষ্ঠানের অবস্থা' : 'Institution Status'}
              </span>
              <Select
                aria-label={isBn ? 'প্রতিষ্ঠানের অবস্থা' : 'Institution Status'}
                value={controlForm.status}
                onChange={(e) =>
                  setControlForm((prev) => ({
                    ...prev,
                    status: e.target.value as 'ACTIVE' | 'SUSPENDED' | 'PENDING',
                  }))
                }
                options={[
                  { value: 'ACTIVE', label: 'ACTIVE' },
                  { value: 'SUSPENDED', label: 'SUSPENDED' },
                  { value: 'PENDING', label: 'PENDING' },
                ]}
              />
            </div>

            {controlTarget?.current_plan && (
              <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <Checkbox
                  id="control-clear-expiry"
                  label={
                    isBn ? 'সীমাহীন মেয়াদ (কোনো এক্সপায়ারি নেই)' : 'Lifetime (clear expiry date)'
                  }
                  checked={controlForm.clearExpiry}
                  onChange={(e) =>
                    setControlForm((prev) => ({ ...prev, clearExpiry: e.target.checked }))
                  }
                />
                {!controlForm.clearExpiry && (
                  <div>
                    <span className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                      {isBn ? 'মেয়াদ শেষের তারিখ' : 'Expiry Date'}
                    </span>
                    <Input
                      type="date"
                      aria-label={isBn ? 'মেয়াদ শেষের তারিখ' : 'Expiry date'}
                      value={controlForm.effectiveToDate}
                      onChange={(e) =>
                        setControlForm((prev) => ({ ...prev, effectiveToDate: e.target.value }))
                      }
                    />
                  </div>
                )}
              </div>
            )}

            <Input
              placeholder={isBn ? 'কারণ / নোট (ঐচ্ছিক)' : 'Reason / note (optional)'}
              value={controlForm.note}
              onChange={(e) => setControlForm((prev) => ({ ...prev, note: e.target.value }))}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setControlTarget(null)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isControlSaving}>
                {isControlSaving
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'সংরক্ষণ করুন'
                    : 'Save'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: PLAN HISTORY */}
      <Dialog
        open={historyTarget !== null}
        onOpenChange={(open) => !open && setHistoryTarget(null)}
      >
        <DialogContent onClose={() => setHistoryTarget(null)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'সাবস্ক্রিপশন ইতিহাস' : 'Plan Assignment History'}</DialogTitle>
            <DialogDescription>{historyTarget?.name}</DialogDescription>
          </DialogHeader>
          {isHistoryLoading ? (
            <div className="py-6 text-center text-xs text-slate-500">Loading...</div>
          ) : historyRows.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              {isBn ? 'কোনো প্ল্যান ইতিহাস নেই।' : 'No assignment records found.'}
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {historyRows.map((row) => (
                <div
                  key={row.id}
                  className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {row.plan.name} ({formatMoney(row.plan.price_amount, row.plan.currency_code)})
                    </span>
                    <Badge size="sm" variant={row.status === 'ACTIVE' ? 'success' : 'secondary'}>
                      {row.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-slate-500">
                    {formatDateShort(row.effective_from)} →{' '}
                    {row.effective_to ? formatDateShort(row.effective_to) : 'Lifetime'}
                  </p>
                  {row.assignment_note && (
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{row.assignment_note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL 4: CREATE / EDIT PLAN */}
      <Dialog open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
        <DialogContent onClose={() => setPlanDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {editingPlan
                ? isBn
                  ? 'প্ল্যান সম্পাদনা'
                  : 'Edit Subscription Plan'
                : isBn
                  ? 'নতুন প্ল্যান তৈরি'
                  : 'Create Subscription Plan'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePlanSubmit} className="space-y-3">
            {!editingPlan && (
              <>
                <Input
                  placeholder="Code (e.g. SCHOOL_PRO)"
                  aria-label="Plan code"
                  value={planForm.code}
                  onChange={(e) => setPlanForm((prev) => ({ ...prev, code: e.target.value }))}
                  required
                />
                <Select
                  aria-label="Institution type"
                  value={planForm.institution_type}
                  onChange={(e) =>
                    setPlanForm((prev) => ({
                      ...prev,
                      institution_type: e.target.value as 'SCHOOL' | 'COACHING_CENTER',
                    }))
                  }
                  options={[
                    { value: 'SCHOOL', label: 'SCHOOL' },
                    { value: 'COACHING_CENTER', label: 'COACHING_CENTER' },
                  ]}
                />
              </>
            )}
            <Input
              placeholder="Plan Name"
              aria-label="Plan name"
              value={planForm.name}
              onChange={(e) => setPlanForm((prev) => ({ ...prev, name: e.target.value }))}
              required
            />
            <Input
              type="number"
              min={0}
              step="0.01"
              aria-label="Price (BDT)"
              placeholder="Price (BDT)"
              value={planForm.price_amount}
              onChange={(e) => setPlanForm((prev) => ({ ...prev, price_amount: e.target.value }))}
              required
            />
            <Checkbox
              id="plan-unlimited-students"
              label={isBn ? 'সীমাহীন শিক্ষার্থী' : 'Unlimited students'}
              checked={planForm.unlimited_students}
              onChange={(e) =>
                setPlanForm((prev) => ({ ...prev, unlimited_students: e.target.checked }))
              }
            />
            {!planForm.unlimited_students && (
              <Input
                type="number"
                min={0}
                aria-label="Student limit"
                placeholder="Student cap (e.g. 250)"
                value={planForm.student_limit}
                onChange={(e) =>
                  setPlanForm((prev) => ({ ...prev, student_limit: e.target.value }))
                }
              />
            )}
            <Checkbox
              id="plan-is-active"
              label={isBn ? 'প্ল্যান সক্রিয়' : 'Plan active'}
              checked={planForm.is_active}
              onChange={(e) => setPlanForm((prev) => ({ ...prev, is_active: e.target.checked }))}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPlanDialogOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isPlanSaving}>
                {isPlanSaving ? 'Saving...' : isBn ? 'সংরক্ষণ' : 'Save Plan'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 5: RECORD MANUAL PAYMENT */}
      <Dialog open={manualPayOpen} onOpenChange={setManualPayOpen}>
        <DialogContent onClose={() => setManualPayOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'ম্যানুয়াল পেমেন্ট রেকর্ড করুন' : 'Record Manual Payment'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleManualPaySubmit} className="space-y-3">
            <Select
              aria-label={isBn ? 'প্রতিষ্ঠান' : 'Institution'}
              value={manualPayForm.institutionId}
              onChange={(e) => {
                const inst = institutions.find((i) => String(i.id) === e.target.value);
                setManualPayForm((prev) => ({
                  ...prev,
                  institutionId: e.target.value,
                  planId: inst?.current_plan?.id || prev.planId,
                  amount: inst?.current_plan?.price_amount || prev.amount,
                }));
              }}
              options={institutions.map((i) => ({ value: String(i.id), label: i.name }))}
            />
            <Select
              aria-label={isBn ? 'প্ল্যান' : 'Plan'}
              value={manualPayForm.planId}
              onChange={(e) => {
                const p = plans.find((item) => item.id === e.target.value);
                setManualPayForm((prev) => ({
                  ...prev,
                  planId: e.target.value,
                  amount: p ? p.price_amount : prev.amount,
                }));
              }}
              options={plans.map((p) => ({
                value: p.id,
                label: `${p.name} (${formatMoney(p.price_amount, p.currency_code)})`,
              }))}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                min={0}
                step="0.01"
                aria-label="Amount"
                placeholder="Amount (BDT)"
                value={manualPayForm.amount}
                onChange={(e) => setManualPayForm((prev) => ({ ...prev, amount: e.target.value }))}
              />
              <Select
                aria-label="Provider"
                value={manualPayForm.provider}
                onChange={(e) =>
                  setManualPayForm((prev) => ({ ...prev, provider: e.target.value }))
                }
                options={[
                  { value: 'bkash', label: 'bKash' },
                  { value: 'nagad', label: 'Nagad' },
                  { value: 'bank', label: 'Bank' },
                  { value: 'cash', label: 'Cash' },
                ]}
              />
            </div>
            <Input
              type="number"
              min={1}
              aria-label={isBn ? 'মেয়াদ বৃদ্ধি (দিন)' : 'Extend subscription days'}
              placeholder={isBn ? 'মেয়াদ বাড়ান (দিন, যেমন 30)' : 'Extend days (e.g. 30)'}
              value={manualPayForm.extendDays}
              onChange={(e) =>
                setManualPayForm((prev) => ({ ...prev, extendDays: e.target.value }))
              }
            />
            <Input
              placeholder={isBn ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
              value={manualPayForm.note}
              onChange={(e) => setManualPayForm((prev) => ({ ...prev, note: e.target.value }))}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setManualPayOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isManualPaySaving}>
                {isManualPaySaving ? 'Saving...' : isBn ? 'পেমেন্ট সংরক্ষণ' : 'Save Payment'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 6: USER PIN RESET */}
      <Dialog open={pinTarget !== null} onOpenChange={(open) => !open && setPinTarget(null)}>
        <DialogContent onClose={() => setPinTarget(null)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন পিন সেট করুন' : 'Reset User PIN'}</DialogTitle>
            <DialogDescription>
              {pinTarget ? `${pinTarget.name} (${pinTarget.phone_number})` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPinSubmit} className="space-y-3">
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              aria-label={isBn ? 'নতুন ৬ ডিজিটের পিন' : 'New 6-digit PIN'}
              placeholder={isBn ? 'নতুন ৬ ডিজিটের পিন লিখুন' : 'Enter new 6-digit PIN'}
              value={newPinValue}
              onChange={(e) => setNewPinValue(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPinTarget(null)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isPinSaving}>
                {isPinSaving ? 'Saving...' : isBn ? 'পিন সেট করুন' : 'Update PIN'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 7: FORCE DELETE USER */}
      <ConfirmationDialog
        open={deleteUserTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteUserTarget(null);
        }}
        title={isBn ? 'ব্যবহারকারী স্থায়ীভাবে মুছবেন?' : 'Permanently delete user?'}
        description={
          deleteUserTarget
            ? isBn
              ? `${deleteUserTarget.phone_number} এবং এর সাথে যুক্ত সকল নোট, ভর্তি ও পরীক্ষার রেকর্ড স্থায়ীভাবে মুছে যাবে।`
              : `${deleteUserTarget.phone_number} and all linked protected records (notes, enrollments, exams) will be permanently deleted.`
            : ''
        }
        confirmLabel={isBn ? 'স্থায়ীভাবে মুছুন' : 'Delete User'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        variant="danger"
        isLoading={isDeletingUser}
        onConfirm={handleForceDeleteUser}
      />
    </div>
  );
}
