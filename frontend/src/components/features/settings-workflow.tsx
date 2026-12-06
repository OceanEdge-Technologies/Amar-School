'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { InstitutionProfile } from '@/types/features';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { notificationService } from '@/lib/api/notification-service';
import { academicService } from '@/lib/api/academic-service';
import { subscriptionService } from '@/lib/api/subscription-service';
import {
  AiNoteAnalysisResponse,
  AiQuestionGenerationResponse,
  AuditLogRecord,
  SmsRecord,
  StorageUsageRecord,
} from '@/lib/api/types';
import { formatNumber } from '@/lib/i18n/formatters';
import { resolveMediaUrl } from '@/lib/utils';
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
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  MessageSquare,
  Zap,
  Info,
  Send,
  History,
  FileText,
  Loader2,
  Search,
  RefreshCw,
  AlertTriangle,
  Bot,
  BrainCircuit,
  ListFilter,
  Check,
  Copy,
  ImagePlus,
  Link2,
  School,
} from 'lucide-react';

function formatLogDate(dateString?: string | null, isBn = true): string {
  if (!dateString) return '-';
  try {
    return new Date(dateString).toLocaleString(isBn ? 'bn-BD' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return dateString;
  }
}

function formatStorageBytes(bytes: number, isBn: boolean): string {
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  if (bytes >= gb) {
    return `${formatNumber((bytes / gb).toFixed(1), isBn ? 'bn' : 'en')} GB`;
  }
  if (bytes >= mb) {
    return `${formatNumber((bytes / mb).toFixed(1), isBn ? 'bn' : 'en')} MB`;
  }
  return `${formatNumber(bytes, isBn ? 'bn' : 'en')} B`;
}

export function SettingsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, institutionId, refreshSession } = useSession();

  const [activeTab, setActiveTab] = useState<'PROFILE' | 'SMS' | 'AUDIT' | 'ENTITLEMENTS'>(
    'PROFILE',
  );
  const [storageUsage, setStorageUsage] = useState<StorageUsageRecord | null>(null);
  const [isStorageLoading, setIsStorageLoading] = useState(false);
  const [profile, setProfile] = useState<InstitutionProfile>({
    id: '',
    code: '',
    nameBn: '',
    nameEn: '',
    type: 'SCHOOL',
    eiinOrRegNo: '',
    phone: '',
    email: '',
    addressBn: '',
    addressEn: '',
    logoUrl: null,
    activeAcademicYear: '',
    plan: 'BASIC',
    smsQuota: { total: 0, used: 0 },
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // SMS State
  const [smsLogs, setSmsLogs] = useState<SmsRecord[]>([]);
  const [isSmsLoading, setIsSmsLoading] = useState(false);
  const [isSendSmsOpen, setIsSendSmsOpen] = useState(false);
  const [smsFormData, setSmsFormData] = useState({
    recipientPhone: '',
    purpose: 'ANNOUNCEMENT',
    content: '',
  });
  const [isSendingSms, setIsSendingSms] = useState(false);

  // Audit State
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [isAuditLoading, setIsAuditLoading] = useState(false);
  const [auditFilter, setAuditFilter] = useState('ALL');

  // AI State (M4.4 preview)
  const [aiSubTab, setAiSubTab] = useState<'QUESTIONS' | 'NOTE_ANALYSIS'>('QUESTIONS');
  const [aiTopic, setAiTopic] = useState('ভগ্নাংশ ও দশমিক');
  const [aiClassLevel, setAiClassLevel] = useState('অষ্টম শ্রেণি');
  const [aiQuestionCount, setAiQuestionCount] = useState(3);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiQuestionsResult, setAiQuestionsResult] = useState<AiQuestionGenerationResponse | null>(
    null,
  );

  const [aiNoteText, setAiNoteText] = useState(
    'আজকের পাঠে আমরা বাংলাদেশের ষড়ঋতু ও তাদের আবহাওয়া পরিবর্তন নিয়ে আলোচনা করেছি। বর্ষাকালে নদীমাতৃক বাংলাদেশে পর্যাপ্ত বৃষ্টিপাত হয় যা ধান ও পাট চাষের জন্য অত্যন্ত উপযোগী।',
  );
  const [aiNoteResult, setAiNoteResult] = useState<AiNoteAnalysisResponse | null>(null);
  const [aiEnvNotice, setAiEnvNotice] = useState<string | null>(null);

  const canEdit = ['HEAD_TEACHER', 'COACHING_DIRECTOR'].includes(currentRole);
  const canManageSms = ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'AUTHORIZED_STAFF'].includes(
    currentRole,
  );
  const canViewAudit = ['HEAD_TEACHER', 'COACHING_DIRECTOR'].includes(currentRole);
  const canUseAi = [
    'HEAD_TEACHER',
    'COACHING_DIRECTOR',
    'ASSISTANT_HEAD_TEACHER',
    'TEACHER',
  ].includes(currentRole);

  const loadSmsData = useCallback(async () => {
    if (!canManageSms) return;
    setIsSmsLoading(true);
    try {
      const logs = await notificationService.getSmsLogs(institutionId || 1);
      setSmsLogs(logs ?? []);
    } catch {
      setSmsLogs([]);
    } finally {
      setIsSmsLoading(false);
    }
  }, [institutionId, canManageSms]);

  const loadAuditData = useCallback(async () => {
    if (!canViewAudit) return;
    setIsAuditLoading(true);
    try {
      const logs = await notificationService.getAuditLogs(institutionId || 1);
      setAuditLogs(logs ?? []);
    } catch {
      setAuditLogs([]);
    } finally {
      setIsAuditLoading(false);
    }
  }, [institutionId, canViewAudit]);

  const loadStorageUsage = useCallback(async () => {
    setIsStorageLoading(true);
    try {
      const snapshot = await subscriptionService.getSnapshot();
      setStorageUsage(snapshot.storage);
    } catch {
      setStorageUsage(null);
    } finally {
      setIsStorageLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'ENTITLEMENTS') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void loadStorageUsage();
    }
  }, [activeTab, loadStorageUsage]);

  const handleTabChange = (tab: 'PROFILE' | 'SMS' | 'AUDIT' | 'ENTITLEMENTS') => {
    setActiveTab(tab);
    if (tab === 'SMS') {
      void loadSmsData();
    } else if (tab === 'AUDIT') {
      void loadAuditData();
    }
  };

  useEffect(() => {
    let cancelled = false;
    academicService
      .getCurrentInstitution()
      .then((inst) => {
        if (cancelled) return;
        const plan = String(
          (inst.settings as Record<string, unknown> | undefined)?.plan ?? 'BASIC',
        );
        setProfile((prev) => ({
          ...prev,
          id: String(inst.id),
          code: inst.code ?? '',
          nameBn: inst.name ?? '',
          nameEn: inst.name ?? '',
          type: inst.institution_type === 'COACHING_CENTER' ? 'COACHING_CENTER' : 'SCHOOL',
          eiinOrRegNo: inst.eiin_or_reg_no ?? '',
          phone: inst.contact_phone ?? '',
          email: inst.contact_email ?? '',
          addressBn: inst.address ?? '',
          addressEn: inst.address ?? '',
          logoUrl: inst.logo_url ?? null,
          plan: plan === 'PREMIUM' ? 'PREMIUM' : 'BASIC',
        }));
      })
      .catch(() => {
        if (cancelled) return;
        setToastMessage(
          isBn ? 'প্রতিষ্ঠানের তথ্য লোড করা যায়নি।' : 'Could not load institution details.',
        );
        setTimeout(() => setToastMessage(null), 5000);
      });
    return () => {
      cancelled = true;
    };
  }, [isBn]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.id) {
      setToastMessage(isBn ? 'প্রতিষ্ঠানের আইডি পাওয়া যায়নি।' : 'Institution id is unavailable.');
      setTimeout(() => setToastMessage(null), 5000);
      return;
    }
    try {
      const updated = await academicService.updateInstitution(profile.id, {
        name: profile.nameEn || profile.nameBn,
        contact_phone: profile.phone,
        contact_email: profile.email,
        address: profile.addressEn || profile.addressBn,
        eiin_or_reg_no: profile.eiinOrRegNo,
        logo: logoFile,
      });
      setProfile((prev) => ({
        ...prev,
        nameBn: updated.name ?? prev.nameBn,
        nameEn: updated.name ?? prev.nameEn,
        eiinOrRegNo: updated.eiin_or_reg_no ?? prev.eiinOrRegNo,
        logoUrl: updated.logo_url ?? prev.logoUrl,
      }));
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
      setLogoFile(null);
      setLogoPreviewUrl(null);
      void refreshSession();
      setToastMessage(
        isBn
          ? 'প্রতিষ্ঠান প্রোফাইল সফলভাবে আপডেট করা হয়েছে।'
          : 'Institution profile updated successfully.',
      );
    } catch {
      setToastMessage(
        isBn ? 'প্রোফাইল সংরক্ষণ করা যায়নি।' : 'Could not save the institution profile.',
      );
    } finally {
      setTimeout(() => setToastMessage(null), 5000);
    }
  };

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsFormData.recipientPhone.trim() || !smsFormData.content.trim()) return;

    setIsSendingSms(true);
    try {
      const newRecord = await notificationService.sendSms(institutionId || 1, {
        recipient_phone: smsFormData.recipientPhone.trim(),
        content: smsFormData.content.trim(),
        purpose: smsFormData.purpose,
      });

      setSmsLogs((prev) => [newRecord, ...prev]);
      setToastMessage(
        isBn ? 'এসএমএস সফলভাবে সারিবদ্ধ করা হয়েছে।' : 'SMS queued successfully for delivery.',
      );
      setIsSendSmsOpen(false);
      setSmsFormData({ recipientPhone: '', purpose: 'ANNOUNCEMENT', content: '' });
    } catch {
      // Optimistic simulated fallback
      const simulated: SmsRecord = {
        id: `sms-${Date.now()}`,
        recipient_phone: smsFormData.recipientPhone.trim(),
        message_text: smsFormData.content.trim(),
        purpose: smsFormData.purpose,
        status: 'QUEUED',
        created_at: new Date().toISOString(),
      };
      setSmsLogs((prev) => [simulated, ...prev]);
      setToastMessage(
        isBn
          ? 'এসএমএস সফলভাবে প্রেরণের জন্য সারিবদ্ধ হয়েছে (সিমুলেটেড)।'
          : 'SMS queued for delivery (Simulated).',
      );
      setIsSendSmsOpen(false);
      setSmsFormData({ recipientPhone: '', purpose: 'ANNOUNCEMENT', content: '' });
    } finally {
      setIsSendingSms(false);
      setTimeout(() => setToastMessage(null), 5000);
    }
  };

  const handleGenerateAiQuestions = async () => {
    if (!aiTopic.trim()) return;
    setIsAiLoading(true);
    setAiEnvNotice(null);
    try {
      const res = await notificationService.generateAiQuestions({
        topic: aiTopic,
        class_level: aiClassLevel,
        count: aiQuestionCount,
      });
      setAiQuestionsResult(res);
    } catch {
      setAiEnvNotice(
        isBn
          ? 'এআই সেবা এখন উপলব্ধ নয়। প্রতিষ্ঠানের প্ল্যান ও সংযোগ যাচাই করে আবার চেষ্টা করুন।'
          : 'AI service is unavailable. Check the institution plan and connection, then try again.',
      );
      setAiQuestionsResult(null);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleAnalyzeAiNote = async () => {
    if (!aiNoteText.trim()) return;
    setIsAiLoading(true);
    setAiEnvNotice(null);
    try {
      const res = await notificationService.analyzeNoteWithAi(aiNoteText);
      setAiNoteResult(res);
    } catch {
      setAiEnvNotice(
        isBn
          ? 'এআই সেবা এখন উপলব্ধ নয়। প্রতিষ্ঠানের প্ল্যান ও সংযোগ যাচাই করে আবার চেষ্টা করুন।'
          : 'AI service is unavailable. Check the institution plan and connection, then try again.',
      );
      setAiNoteResult(null);
    } finally {
      setIsAiLoading(false);
    }
  };

  const filteredAuditLogs = auditLogs.filter((log) => {
    if (auditFilter === 'ALL') return true;
    return log.action_code === auditFilter;
  });

  const smsPercent = Math.round((profile.smsQuota.used / profile.smsQuota.total) * 100);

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

      {/* Tabs */}
      <div className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => handleTabChange('PROFILE')}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'PROFILE'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>{isBn ? 'প্রতিষ্ঠান প্রোফাইল ও যোগাযোগ' : 'Institution Profile'}</span>
        </button>

        {canManageSms && (
          <button
            onClick={() => handleTabChange('SMS')}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'SMS'
                ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>{isBn ? 'এসএমএস গেটওয়ে ও লগ' : 'SMS Gateway & Logs'}</span>
          </button>
        )}

        {canViewAudit && (
          <button
            onClick={() => handleTabChange('AUDIT')}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'AUDIT'
                ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{isBn ? 'অডিট ও নিরাপত্তা লগ' : 'Audit & Security Logs'}</span>
          </button>
        )}

        <button
          onClick={() => handleTabChange('ENTITLEMENTS')}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'ENTITLEMENTS'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>{isBn ? 'প্ল্যান ও এআই সুবিধা (D04)' : 'Plan & AI Entitlements'}</span>
        </button>
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'PROFILE' && (
        <div className="space-y-6">
          <Card className="border-emerald-200 bg-emerald-50 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <CardHeader className="border-b border-emerald-100 pb-3 dark:border-emerald-900/60">
              <CardTitle className="text-base font-bold text-emerald-900 dark:text-emerald-200">
                {isBn ? 'প্রতিষ্ঠানের জয়েন কোড' : 'School join code'}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
                {isBn
                  ? 'শিক্ষার্থী, শিক্ষক ও স্টাফদের এই কোডটি দিন — তারা নিবন্ধনের সময় এটি দিয়ে সরাসরি যুক্ত হতে পারবেন।'
                  : 'Share this code with students, teachers, and staff so they can join during sign-up.'}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="rounded-lg bg-white px-3 py-1.5 font-mono text-sm font-bold text-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
                  {profile.code || '—'}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  disabled={!profile.code}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(profile.code);
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 2000);
                    } catch {
                      // Clipboard unavailable.
                    }
                  }}
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedCode ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}
                  </span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  disabled={!profile.code}
                  onClick={async () => {
                    if (typeof window === 'undefined' || !profile.code) return;
                    const url = `${window.location.origin}/register?school_code=${encodeURIComponent(profile.code)}`;
                    try {
                      await navigator.clipboard.writeText(url);
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2000);
                    } catch {
                      // Clipboard unavailable.
                    }
                  }}
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedLink
                      ? isBn
                        ? 'লিংক কপি'
                        : 'Link Copied'
                      : isBn
                        ? 'ইনভাইট লিংক'
                        : 'Invite Link'}
                  </span>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'প্রাতিষ্ঠানিক পরিচিতি ও তথ্যাবলি' : 'Institutional Information'}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                    {logoPreviewUrl || resolveMediaUrl(profile.logoUrl) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoPreviewUrl || resolveMediaUrl(profile.logoUrl)!}
                        alt={profile.nameBn || profile.nameEn || 'School logo'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <School className="h-6 w-6 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'প্রতিষ্ঠানের লোগো' : 'Institution Logo'}
                    </p>
                    {canEdit && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isBn ? 'লোগো পরিবর্তন করুন' : 'Change Logo'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
                              URL.revokeObjectURL(logoPreviewUrl);
                            }
                            setLogoFile(file);
                            setLogoPreviewUrl(URL.createObjectURL(file));
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'প্রতিষ্ঠানের নাম (বাংলায়)' : 'Institution Name (Bangla)'}
                    </label>
                    <Input
                      value={profile.nameBn}
                      aria-label={isBn ? 'প্রতিষ্ঠানের নাম (বাংলায়)' : 'Institution Name (Bangla)'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, nameBn: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'প্রতিষ্ঠানের নাম (ইংরেজিতে)' : 'Institution Name (English)'}
                    </label>
                    <Input
                      value={profile.nameEn}
                      aria-label={isBn ? 'প্রতিষ্ঠানের নাম (ইংরেজিতে)' : 'Institution Name (English)'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, nameEn: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'EIIN বা নিবন্ধন নম্বর' : 'EIIN / Reg No'}
                    </label>
                    <Input
                      value={profile.eiinOrRegNo}
                      aria-label={isBn ? 'EIIN বা নিবন্ধন নম্বর' : 'EIIN or Registration Number'}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, eiinOrRegNo: e.target.value }))
                      }
                      disabled={!canEdit}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'মোবাইল নম্বর' : 'Official Phone'}
                    </label>
                    <Input
                      value={profile.phone}
                      aria-label={isBn ? 'মোবাইল নম্বর' : 'Official Phone'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, phone: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'ইমেইল ঠিকানা' : 'Official Email'}
                    </label>
                    <Input
                      value={profile.email}
                      aria-label={isBn ? 'ইমেইল ঠিকানা' : 'Official Email'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, email: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isBn ? 'প্রতিষ্ঠানের সম্পূর্ণ ঠিকানা' : 'Full Address'}
                  </label>
                  <Input
                    value={profile.addressBn}
                    aria-label={isBn ? 'প্রতিষ্ঠানের সম্পূর্ণ ঠিকানা' : 'Full Address'}
                    onChange={(e) => setProfile((prev) => ({ ...prev, addressBn: e.target.value }))}
                    disabled={!canEdit}
                  />
                </div>

                {canEdit && (
                  <div className="flex justify-end pt-2">
                    <Button type="submit" variant="primary">
                      {isBn ? 'সংরক্ষণ করুন' : 'Save Changes'}
                    </Button>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Automated SMS Quota Overview Card */}
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isBn ? 'স্বয়ংক্রিয় অভিভাবক এসএমএস কোটা' : 'Automated Guardian SMS Quota'}
                </CardTitle>
                <Badge variant="outline" className="text-xs">
                  BTRC Gateway
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  {isBn ? 'ব্যবহৃত এসএমএস সংখ্যা:' : 'SMS Used:'}
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {profile.smsQuota.used} / {profile.smsQuota.total} {isBn ? 'টি' : ''} (
                  {smsPercent}%)
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${smsPercent}%` }}
                />
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'অনুপস্থিতি ও জরুরি নোটিফিকেশনের জন্য স্বয়ংক্রিয় বাংলা এসএমএস পাঠানো হয়।'
                  : 'Automated SMS alerts sent to guardians for absent attendance.'}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: SMS Gateway & Outbox */}
      {activeTab === 'SMS' && canManageSms && (
        <div className="space-y-6">
          {/* SMS Quota Overview Card */}
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? 'এসএমএস গেটওয়ে ও কোটা তথ্য' : 'SMS Gateway & Quota Status'}
                  </CardTitle>
                  <p className="text-xs text-slate-500">
                    {isBn
                      ? 'অনুপস্থিতি ও জরুরি অ্যালার্টের জন্য বিটিআরসি অনুমোদিত বাংলা এসএমএস প্রেরক'
                      : 'BTRC-compliant SMS outbox for attendance and emergency alerts'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadSmsData}
                    disabled={isSmsLoading}
                    className="flex items-center gap-1.5"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSmsLoading ? 'animate-spin' : ''}`} />
                    <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsSendSmsOpen(true)}
                    className="flex items-center gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{isBn ? 'নতুন এসএমএস পাঠান' : 'Dispatch SMS'}</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  {isBn ? 'ব্যবহৃত এসএমএস সংখ্যা:' : 'SMS Used:'}
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {formatNumber(profile.smsQuota.used, locale)} /{' '}
                  {formatNumber(profile.smsQuota.total, locale)} {isBn ? 'টি' : ''} (
                  {formatNumber(smsPercent, locale)}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${smsPercent}%` }}
                />
              </div>
            </CardContent>
          </Card>

          {/* SMS Outbox Logs Table */}
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'আউটবাউন্ড এসএমএস ডেলিভারি রেকর্ডস' : 'Outbound SMS Delivery Logs'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">
                        {isBn ? 'প্রাপক মোবাইল' : 'Recipient Phone'}
                      </th>
                      <th className="px-4 py-3 font-semibold">{isBn ? 'উদ্দেশ্য' : 'Purpose'}</th>
                      <th className="px-4 py-3 font-semibold">
                        {isBn ? 'বার্তার বিবরণ' : 'Message Text'}
                      </th>
                      <th className="px-4 py-3 font-semibold">{isBn ? 'অবস্থা' : 'Status'}</th>
                      <th className="px-4 py-3 font-semibold">{isBn ? 'সময়' : 'Timestamp'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {isSmsLoading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-emerald-600" />
                          <span>{isBn ? 'এসএমএস লগ লোড হচ্ছে...' : 'Loading SMS logs...'}</span>
                        </td>
                      </tr>
                    ) : smsLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          {isBn ? 'কোনো এসএমএস রেকর্ড পাওয়া যায়নি।' : 'No SMS logs found.'}
                        </td>
                      </tr>
                    ) : (
                      smsLogs.map((sms) => (
                        <tr key={sms.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-mono font-medium text-slate-900 dark:text-slate-100">
                            {sms.recipient_phone}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className="text-[10px]">
                              {sms.purpose || 'GENERAL'}
                            </Badge>
                          </td>
                          <td className="max-w-xs truncate px-4 py-3 text-slate-700 dark:text-slate-300">
                            {sms.message_text || sms.message_body}
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant={
                                sms.status === 'DELIVERED'
                                  ? 'success'
                                  : sms.status === 'SENT'
                                    ? 'info'
                                    : sms.status === 'FAILED'
                                      ? 'destructive'
                                      : 'outline'
                              }
                              className="text-[10px]"
                            >
                              {sms.status || sms.delivery_status || 'QUEUED'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {formatLogDate(sms.created_at, isBn)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 3: Audit Trail */}
      {activeTab === 'AUDIT' && canViewAudit && (
        <div className="space-y-6">
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? 'প্রাতিষ্ঠানিক অডিট ও নিরাপত্তা কার্যক্রম' : 'Tenant Audit & Security Trail'}
                  </CardTitle>
                  <p className="text-xs text-slate-500">
                    {isBn
                      ? 'অপরিবর্তনযোগ্য নিরাপত্তা ও কার্যক্রম লগ (M3.7, OCE-69)'
                      : 'Append-only tamper-evident compliance audit trail (M3.7, OCE-69)'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={auditFilter}
                    aria-label={isBn ? 'অ্যাকশন কোড ফিল্টার' : 'Filter by action code'}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="ALL">{isBn ? 'সকল কার্যক্রম' : 'All Actions'}</option>
                    <option value="ACADEMIC_YEAR_ACTIVATE">ACADEMIC_YEAR_ACTIVATE</option>
                    <option value="STUDENT_ENROLL">STUDENT_ENROLL</option>
                    <option value="AUTH_LOGIN">AUTH_LOGIN</option>
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadAuditData}
                    disabled={isAuditLoading}
                    className="flex items-center gap-1.5"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isAuditLoading ? 'animate-spin' : ''}`} />
                    <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">{isBn ? 'সময়' : 'Timestamp'}</th>
                      <th className="px-4 py-3 font-semibold">{isBn ? 'ব্যবহারকারী' : 'Actor'}</th>
                      <th className="px-4 py-3 font-semibold">{isBn ? 'অ্যাকশন' : 'Action Code'}</th>
                      <th className="px-4 py-3 font-semibold">{isBn ? 'রিসোর্স' : 'Entity'}</th>
                      <th className="px-4 py-3 font-semibold">
                        {isBn ? 'উৎস ও আইপি' : 'Source / IP'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {isAuditLoading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-emerald-600" />
                          <span>{isBn ? 'অডিট রেকর্ড লোড হচ্ছে...' : 'Loading audit trail...'}</span>
                        </td>
                      </tr>
                    ) : filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          {isBn ? 'কোনো অডিট রেকর্ড পাওয়া যায়নি।' : 'No audit records found.'}
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                            {formatLogDate(log.occurred_at || log.created_at, isBn)}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                            {log.actor_label || `User #${log.actor_user_id || 'System'}`}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              {log.action_code || log.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                            {log.entity_type || log.resource_type}:{' '}
                            {log.entity_id || log.resource_id}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                            {log.source} ({log.ip_address || 'Internal'})
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 4: Entitlements & AI Preview */}
      {activeTab === 'ENTITLEMENTS' && (
        <div className="space-y-6">
          {/* Private storage allowance (D79) */}
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'প্রাইভেট স্টোরেজ ব্যবহার' : 'Private storage usage'}
              </CardTitle>
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'প্ল্যান অনুযায়ী ডকুমেন্ট, ক্লাস নোট ও সাধারণ ফাইলের মোট সীমা'
                  : 'Total allowance for documents, class notes and general uploads'}
              </p>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {isStorageLoading ? (
                <p className="text-xs text-slate-500">{isBn ? 'লোড হচ্ছে…' : 'Loading…'}</p>
              ) : storageUsage ? (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatStorageBytes(storageUsage.used_bytes, isBn)}
                      <span className="font-normal text-slate-500">
                        {' / '}
                        {storageUsage.unlimited
                          ? isBn
                            ? 'আনলিমিটেড'
                            : 'Unlimited'
                          : formatStorageBytes(storageUsage.limit_bytes ?? 0, isBn)}
                      </span>
                    </p>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {storageUsage.plan ?? (isBn ? 'ফ্রি' : 'Free')}
                    </Badge>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={
                      storageUsage.unlimited || !storageUsage.limit_bytes
                        ? 0
                        : Math.min(
                            100,
                            Math.round((storageUsage.used_bytes / storageUsage.limit_bytes) * 100),
                          )
                    }
                    className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  >
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{
                        width: `${
                          storageUsage.unlimited || !storageUsage.limit_bytes
                            ? 0
                            : Math.min(
                                100,
                                Math.round(
                                  (storageUsage.used_bytes / storageUsage.limit_bytes) * 100,
                                ),
                              )
                        }%`,
                      }}
                    />
                  </div>
                  {!storageUsage.unlimited && storageUsage.remaining_bytes !== null && (
                    <p className="text-xs text-slate-500">
                      {isBn
                        ? `বাকি: ${formatStorageBytes(storageUsage.remaining_bytes, isBn)}`
                        : `Remaining: ${formatStorageBytes(storageUsage.remaining_bytes, isBn)}`}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  {isBn ? 'স্টোরেজ ব্যবহারের তথ্য পাওয়া যায়নি।' : 'Storage usage could not be loaded.'}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Plan Entitlement Matrix Card (OCE-50 Boundary) */}
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? 'রিলিজ ওয়ান প্ল্যান ও ফিচার সুবিধা' : 'Release One Plan & AI Matrix'}
                  </CardTitle>
                  <p className="text-xs text-slate-500">
                    {isBn
                      ? 'D04 সেকশন ৯ ও PRD Addendum v1.1 অনুসারে অনুমোদিত সুবিধা'
                      : 'Authorized features per D04 Section 9 & PRD Addendum v1.1'}
                  </p>
                </div>
                {profile.plan === 'PREMIUM' && (
                  <Badge variant="success" className="flex items-center gap-1 text-xs font-bold">
                    <Zap className="h-3 w-3" />
                    <span>PREMIUM AI ACTIVE</span>
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-4">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {/* Basic Plan */}
                <div className="space-y-3 rounded-xl border border-slate-200 p-5 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {isBn ? 'বেসিক প্রাতিষ্ঠানিক সুবিধা (Basic)' : 'Basic Institutional Plan'}
                    </h4>
                    <Badge variant="outline" className="text-xs">
                      {isBn ? 'অন্তর্ভুক্ত' : 'Included'}
                    </Badge>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'শিক্ষার্থী ও শিক্ষক ডিরেক্টরি ব্যবস্থাপনা'
                          : 'Student & Teacher Directory'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'দৈনিক শ্রেণিভিত্তিক উপস্থিতি ট্র্যাকিং'
                          : 'Daily Class Attendance Tracking'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'পরীক্ষার নম্বর প্রদান ও রেজাল্ট প্রকাশ'
                          : 'Marks Entry & Result Publishing'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn ? 'অভিভাবকদের স্বয়ংক্রিয় এসএমএস অ্যালার্ট' : 'Automated SMS Alerts'}
                      </span>
                    </li>
                  </ul>
                </div>

                {/* Premium AI Plan */}
                <div className="space-y-3 rounded-xl border-2 border-emerald-500 bg-emerald-50/20 p-5 dark:border-emerald-500 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      <span>
                        {isBn ? 'প্রিমিয়াম এআই সুবিধা (Premium AI)' : 'Premium AI Features'}
                      </span>
                    </h4>
                    <Badge variant="success" className="text-xs">
                      {isBn ? 'সক্রিয়' : 'Active'}
                    </Badge>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'দৈনিক উপস্থিতি অসামঞ্জস্যতা সনাক্তকরণ'
                          : 'Attendance Anomaly Detection'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'স্বয়ংক্রিয় বাংলা কুইজ ও প্রশ্ন জেনারেটর'
                          : 'Bangla Quiz & Question Generator'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'স্টাডি নোটস এআই সারাংশ ও ধারণা বিশ্লেষণ'
                          : 'Study Notes Analysis & Key Concepts'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'স্বয়ংক্রিয় বাংলা রিপোর্ট সামারি জেনারেশন'
                          : 'Automated Bangla Report Summaries'}
                      </span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* DEC-04 Boundary Clarification */}
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {isBn
                      ? 'মাইলস্টোন পরিসীমা ও পরিধি নীতি (DEC-04):'
                      : 'Milestone Boundary Policy (DEC-04):'}
                  </span>
                  <p className="mt-0.5">
                    {isBn
                      ? 'ফি কালেকশন, পেমেন্ট গেটওয়ে এবং বহিরাগত অভিভাবক সেলফ-সার্ভিস পোর্টাল রিলিজ ওয়ান থেকে সুনির্দিষ্টভাবে স্থগিত রয়েছে। প্রতিষ্ঠান প্রশাসন ও শিক্ষক মূল্যায়নের ওপর প্রাধান্য দেওয়া হয়েছে।'
                      : 'Fee collection, payment gateways, and external guardian self-service portals are strictly deferred from Release One.'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Interactive AI Preview Section (SEC-005 Controlled Environment) */}
          {canUseAi && (
            <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BrainCircuit className="h-5 w-5 text-emerald-600" />
                    <div>
                      <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {isBn ? 'প্রিমিয়াম এআই সহায়ক টুলস' : 'Premium AI Assistant Tools'}
                      </CardTitle>
                      <p className="text-xs text-slate-500">
                        {isBn
                          ? 'PRD SEC-005: ডেভেলপমেন্ট পরিবেশে সক্রিয় পরীক্ষামূলক এআই সুবিধা'
                          : 'PRD SEC-005: Development environment AI preview and evaluation tools'}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="font-mono text-xs text-slate-600">
                    /api/v1/ai/
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-6 pt-4">
                {aiEnvNotice && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>{aiEnvNotice}</span>
                  </div>
                )}

                {/* AI Sub-Tabs */}
                <div className="flex border-b border-slate-200 dark:border-slate-800">
                  <button
                    onClick={() => setAiSubTab('QUESTIONS')}
                    className={`flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
                      aiSubTab === 'QUESTIONS'
                        ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
                        : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span>{isBn ? '১. কুইজ ও প্রশ্ন জেনারেটর' : '1. Quiz Question Generator'}</span>
                  </button>

                  <button
                    onClick={() => setAiSubTab('NOTE_ANALYSIS')}
                    className={`flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
                      aiSubTab === 'NOTE_ANALYSIS'
                        ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
                        : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{isBn ? '২. স্টাডি নোট বিশ্লেষণ ও সারাংশ' : '2. Study Note Analyzer'}</span>
                  </button>
                </div>

                {/* SubTab 1: Question Generator */}
                {aiSubTab === 'QUESTIONS' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {isBn ? 'পাঠ্য বিষয় / টপিক' : 'Subject Topic'}
                        </label>
                        <Input
                          value={aiTopic}
                          aria-label={isBn ? 'পাঠ্য বিষয় / টপিক' : 'Subject Topic'}
                          onChange={(e) => setAiTopic(e.target.value)}
                          placeholder={isBn ? 'উদা: গতি ও বল' : 'e.g. Fractions & Decimals'}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {isBn ? 'শ্রেণি / লেভেল' : 'Class Grade Level'}
                        </label>
                        <Input
                          value={aiClassLevel}
                          aria-label={isBn ? 'শ্রেণি / লেভেল' : 'Class Grade Level'}
                          onChange={(e) => setAiClassLevel(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {isBn ? 'প্রশ্নের সংখ্যা' : 'Question Count'}
                        </label>
                        <Input
                          type="number"
                          min={1}
                          max={5}
                          value={aiQuestionCount}
                          aria-label={isBn ? 'প্রশ্নের সংখ্যা' : 'Question Count'}
                          onChange={(e) => setAiQuestionCount(Number(e.target.value))}
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleGenerateAiQuestions}
                        disabled={isAiLoading || !aiTopic.trim()}
                        className="flex items-center gap-1.5"
                      >
                        {isAiLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>{isBn ? 'বাংলা প্রশ্ন তৈরি করুন' : 'Generate Questions'}</span>
                      </Button>
                    </div>

                    {/* Result Card */}
                    {aiQuestionsResult && (
                      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {isBn ? 'উৎপন্ন প্রশ্নাবলি:' : 'Generated Questions:'}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            Provider: {aiQuestionsResult.provider}
                          </span>
                        </div>

                        <div className="space-y-3">
                          {aiQuestionsResult.questions.map((q, idx) => (
                            <div
                              key={q.id || idx}
                              className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <h5 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {formatNumber(idx + 1, locale)}. {q.question_text}
                                </h5>
                                <Badge variant="outline" className="text-[10px]">
                                  {q.difficulty}
                                </Badge>
                              </div>
                              <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                {q.options.map((opt, optIdx) => (
                                  <div
                                    key={optIdx}
                                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs ${
                                      optIdx === q.correct_option_index
                                        ? 'border border-emerald-300 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    <span className="font-mono text-[10px]">
                                      ({String.fromCharCode(65 + optIdx)})
                                    </span>
                                    <span>{opt}</span>
                                    {optIdx === q.correct_option_index && (
                                      <Check className="ml-auto h-3 w-3 text-emerald-600" />
                                    )}
                                  </div>
                                ))}
                              </div>
                              {q.explanation && (
                                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                                    {isBn ? 'ব্যাখ্যা: ' : 'Explanation: '}
                                  </span>
                                  {q.explanation}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* SubTab 2: Note Analysis */}
                {aiSubTab === 'NOTE_ANALYSIS' && (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {isBn ? 'বিশ্লেষণের জন্য পাঠ্য নোট লিখুন' : 'Class Note Text for Analysis'}
                      </label>
                      <textarea
                        value={aiNoteText}
                        aria-label={isBn ? 'বিশ্লেষণের জন্য পাঠ্য নোট' : 'Class Note Text'}
                        onChange={(e) => setAiNoteText(e.target.value)}
                        rows={4}
                        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        placeholder={
                          isBn ? 'নোটের বক্তব্য বা পাঠ্যাংশ এখানে লিখুন...' : 'Enter note text here...'
                        }
                      />
                    </div>

                    <div className="flex justify-end">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleAnalyzeAiNote}
                        disabled={isAiLoading || !aiNoteText.trim()}
                        className="flex items-center gap-1.5"
                      >
                        {isAiLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BrainCircuit className="h-3.5 w-3.5" />
                        )}
                        <span>{isBn ? 'নোট বিশ্লেষণ ও সারাংশ তৈরি' : 'Analyze Note with AI'}</span>
                      </Button>
                    </div>

                    {/* Note Analysis Result */}
                    {aiNoteResult && (
                      <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                        <div>
                          <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {isBn ? 'স্বয়ংক্রিয় সারসংক্ষেপ:' : 'Executive Summary:'}
                          </h5>
                          <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                            {aiNoteResult.summary}
                          </p>
                        </div>

                        <div>
                          <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {isBn ? 'মূল ধারণাসমূহ (Key Concepts):' : 'Key Concepts:'}
                          </h5>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {aiNoteResult.key_concepts.map((concept, cIdx) => (
                              <Badge key={cIdx} variant="success" className="text-xs font-medium">
                                {concept}
                              </Badge>
                            ))}
                          </div>
                        </div>

                        {aiNoteResult.suggested_questions &&
                          aiNoteResult.suggested_questions.length > 0 && (
                            <div>
                              <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                {isBn ? 'প্রস্তাবিত পর্যালোচনা প্রশ্ন:' : 'Suggested Review Questions:'}
                              </h5>
                              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-400">
                                {aiNoteResult.suggested_questions.map((sq, sqIdx) => (
                                  <li key={sqIdx}>{sq}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Send SMS Dialog */}
      {isSendSmsOpen && (
        <Dialog open={isSendSmsOpen} onOpenChange={setIsSendSmsOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{isBn ? 'নতুন এসএমএস পাঠান' : 'Dispatch Outbound SMS'}</DialogTitle>
              <DialogDescription>
                {isBn
                  ? 'বিটিআরসি নিয়মাবলী মেনে নিবন্ধিত অভিভাবক বা শিক্ষকের ফোনে বার্তা পাঠান।'
                  : 'Send an authorized SMS message to an active member or guardian.'}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSendSms} className="mt-2 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'প্রাপক মোবাইল নম্বর (+৮৮০...)' : 'Recipient Phone Number'}
                </label>
                <Input
                  value={smsFormData.recipientPhone}
                  aria-label={isBn ? 'প্রাপক মোবাইল নম্বর' : 'Recipient Phone Number'}
                  onChange={(e) =>
                    setSmsFormData((prev) => ({ ...prev, recipientPhone: e.target.value }))
                  }
                  placeholder="01712345678"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'বার্তার উদ্দেশ্য' : 'SMS Purpose'}
                </label>
                <select
                  value={smsFormData.purpose}
                  aria-label={isBn ? 'বার্তার উদ্দেশ্য' : 'SMS Purpose'}
                  onChange={(e) => setSmsFormData((prev) => ({ ...prev, purpose: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="ANNOUNCEMENT">
                    {isBn ? 'সাধারণ ঘোষণা (Announcement)' : 'Announcement'}
                  </option>
                  <option value="ATTENDANCE">
                    {isBn ? 'উপস্থিতি সতর্কতা (Attendance)' : 'Attendance Alert'}
                  </option>
                  <option value="ACADEMIC">
                    {isBn ? 'একাডেমিক তথ্য (Academic)' : 'Academic Information'}
                  </option>
                  <option value="EMERGENCY">
                    {isBn ? 'জরুরি নোটিশ (Emergency)' : 'Emergency Notice'}
                  </option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isBn ? 'বার্তার বিষয়বস্তু (বাংলায়)' : 'Message Content'}
                  </label>
                  <span className="text-[10px] text-slate-400">
                    {smsFormData.content.length} {isBn ? 'অক্ষর' : 'chars'}
                  </span>
                </div>
                <textarea
                  value={smsFormData.content}
                  aria-label={isBn ? 'বার্তার বিষয়বস্তু' : 'Message Content'}
                  onChange={(e) => setSmsFormData((prev) => ({ ...prev, content: e.target.value }))}
                  rows={3}
                  required
                  placeholder={
                    isBn
                      ? 'সম্মানিত অভিভাবক, আগামীকালের প্রতিষ্ঠান বন্ধের বিজ্ঞপ্তি...'
                      : 'Dear guardian, institution holiday notice for tomorrow...'
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setIsSendSmsOpen(false)}>
                  {isBn ? 'বাতিল' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSendingSms || !smsFormData.recipientPhone || !smsFormData.content}
                  className="flex items-center gap-1.5"
                >
                  {isSendingSms ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>{isBn ? 'প্রেরণ নিশ্চিত করুন' : 'Confirm Dispatch'}</span>
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
