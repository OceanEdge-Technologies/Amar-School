'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Check,
  Copy,
  Hash,
  ImagePlus,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  School,
  Trash2,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { institutionService, OnboardInstitutionResponse } from '@/lib/api/institution-service';
import { subscriptionService } from '@/lib/api/subscription-service';
import { isApiError } from '@/lib/api/errors';
import { resolveMediaUrl } from '@/lib/utils';
import type { OnboardingPaymentInfo, PublicPlanRecord } from '@/lib/api/types';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/feedback/inline-error';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { DemoPaymentPanel } from './demo-payment-panel';
import { PricingPlanSelector } from './pricing-plan-selector';

type Step = 'school' | 'payment' | 'done';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

/**
 * Post-sign-up onboarding for a Head Teacher / Coaching Director.
 *
 * Step 1 creates the school/institution with logo and basic info, generating a
 * unique join code. Step 2 displays the generated join code and invite link so
 * students, teachers, and staff can join immediately.
 */
export function OnboardingWizard() {
  const router = useRouter();
  const { locale } = useI18n();
  const { user, sessionStatus, refreshSession } = useSession();
  const isBn = locale === 'bn';

  const [step, setStep] = React.useState<Step>('school');
  const [schoolName, setSchoolName] = React.useState('');
  const [schoolType, setSchoolType] = React.useState<'SCHOOL' | 'COACHING_CENTER'>(() =>
    user?.role === 'COACHING_DIRECTOR' ? 'COACHING_CENTER' : 'SCHOOL',
  );
  const [eiinOrRegNo, setEiinOrRegNo] = React.useState('');
  const [contactPhone, setContactPhone] = React.useState<string | null>(null);
  const [contactEmail, setContactEmail] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [logoFile, setLogoFile] = React.useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = React.useState<string | null>(null);
  const [plans, setPlans] = React.useState<PublicPlanRecord[]>([]);
  const [plansLoadedFor, setPlansLoadedFor] = React.useState<'SCHOOL' | 'COACHING_CENTER' | null>(
    null,
  );
  const [selectedPlan, setSelectedPlan] = React.useState<PublicPlanRecord | null>(null);
  const [planError, setPlanError] = React.useState<string | null>(null);
  const [pendingPayment, setPendingPayment] = React.useState<OnboardingPaymentInfo | null>(null);
  const isLoadingPlans = step === 'school' && plansLoadedFor !== schoolType;

  const [createdInstitution, setCreatedInstitution] = React.useState<
    OnboardInstitutionResponse['institution'] | null
  >(null);
  const [joinCode, setJoinCode] = React.useState('');
  const [academicYearId, setAcademicYearId] = React.useState('');
  const [institutionId, setInstitutionId] = React.useState<number | null>(null);

  const [showOptionalClass, setShowOptionalClass] = React.useState(false);
  const [className, setClassName] = React.useState('');
  const [classCreatedName, setClassCreatedName] = React.useState<string | null>(null);

  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSavingClass, setIsSavingClass] = React.useState(false);
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const effectiveContactPhone = contactPhone ?? user?.phone_number ?? '';

  React.useEffect(() => {
    return () => {
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  React.useEffect(() => {
    if (step !== 'school') return;
    let cancelled = false;
    subscriptionService
      .getPublicPlans(schoolType)
      .then((rows) => {
        if (cancelled) return;
        setPlans(rows);
        setPlansLoadedFor(schoolType);
        setSelectedPlan((prev) => {
          if (prev && rows.some((item) => item.id === prev.id)) return prev;
          return rows.length === 1 ? rows[0] : null;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setPlans([]);
        setPlansLoadedFor(schoolType);
      });
    return () => {
      cancelled = true;
    };
  }, [step, schoolType]);

  React.useEffect(() => {
    if (sessionStatus === 'UNAUTHENTICATED' || sessionStatus === 'EXPIRED') {
      router.replace('/login?redirect=%2Fonboarding');
    } else if (sessionStatus === 'PENDING_APPROVAL') {
      router.replace('/registration-pending');
    } else if (sessionStatus === 'AUTHENTICATED' && institutionId === null) {
      // Already has a school — no onboarding needed.
      router.replace('/dashboard');
    }
  }, [sessionStatus, institutionId, router]);

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type && !ALLOWED_LOGO_TYPES.includes(file.type)) {
      setError(
        isBn
          ? 'লোগো অবশ্যই PNG, JPG, WEBP অথবা SVG ফরম্যাটের ছবি হতে হবে।'
          : 'Logo must be a PNG, JPG, WEBP, or SVG image.',
      );
      event.target.value = '';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        isBn
          ? 'লোগোর ফাইল সাইজ ২ মেগাবাইটের বেশি হতে পারবে না।'
          : 'Logo file size must not exceed 2 MB.',
      );
      event.target.value = '';
      return;
    }

    if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreviewUrl);
    }
    setError(null);
    setLogoFile(file);
    setLogoPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveLogo = () => {
    if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreviewUrl);
    }
    setLogoFile(null);
    setLogoPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCreateSchool = async (event: React.FormEvent) => {
    event.preventDefault();
    if (schoolName.trim().length < 2) {
      setError(isBn ? 'প্রতিষ্ঠানের নাম লিখুন।' : 'Enter the institution name.');
      return;
    }
    if (plans.length > 0 && !selectedPlan) {
      setPlanError(isBn ? 'একটি প্রাইসিং প্ল্যান নির্বাচন করুন।' : 'Please select a pricing plan.');
      return;
    }
    setIsSaving(true);
    setError(null);
    setPlanError(null);
    try {
      const result = await institutionService.onboard({
        name: schoolName.trim(),
        institution_type: schoolType,
        logo: logoFile,
        eiin_or_reg_no: eiinOrRegNo.trim() || undefined,
        contact_phone: effectiveContactPhone.trim() || undefined,
        contact_email: contactEmail.trim() || undefined,
        address: address.trim() || undefined,
        plan_id: selectedPlan?.id,
        plan_code: selectedPlan?.code,
      });
      setCreatedInstitution(result.institution);
      setJoinCode(result.institution.code);
      setAcademicYearId(result.academic_year?.id ?? '');
      setInstitutionId(result.institution.id);
      if (result.payment?.required) {
        setPendingPayment(result.payment);
        await refreshSession();
        setStep('payment');
      } else {
        await refreshSession();
        setStep('done');
      }
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'প্রতিষ্ঠান তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not create the institution. Please try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateClass = async (event: React.FormEvent) => {
    event.preventDefault();
    if (className.trim().length < 1) {
      setError(isBn ? 'ক্লাসের নাম লিখুন।' : 'Enter the class name.');
      return;
    }
    setIsSavingClass(true);
    setError(null);
    try {
      await academicService.createClass(
        {
          name: className.trim(),
          class_type: schoolType === 'COACHING_CENTER' ? 'COACHING_BATCH' : 'CLASS_GRADE',
          academic_year: academicYearId,
        },
        institutionId ? { institutionId } : undefined,
      );
      setClassCreatedName(className.trim());
      setClassName('');
      setShowOptionalClass(false);
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'ক্লাস তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not create the class. Please try again.',
      );
    } finally {
      setIsSavingClass(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(joinCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard unavailable — the code is still visible to copy manually.
    }
  };

  const handleCopyInviteLink = async () => {
    if (typeof window === 'undefined') return;
    const inviteUrl = `${window.location.origin}/register?school_code=${encodeURIComponent(joinCode)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  if (sessionStatus === 'INITIALIZING') {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{isBn ? 'লোড হচ্ছে…' : 'Loading…'}</span>
      </div>
    );
  }

  const displayedLogoUrl = resolveMediaUrl(createdInstitution?.logo_url) ?? logoPreviewUrl ?? null;

  return (
    <div>
      <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <span
          className={
            step === 'school'
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-400 dark:text-slate-500'
          }
        >
          1. {isBn ? 'প্রতিষ্ঠান তৈরি ও তথ্য' : 'Create School & Info'}
        </span>
        <span>→</span>
        <span className={step === 'payment' ? 'text-emerald-700 dark:text-emerald-400' : ''}>
          2. {isBn ? 'পেমেন্ট' : 'Payment'}
        </span>
        <span>→</span>
        <span className={step === 'done' ? 'text-emerald-700 dark:text-emerald-400' : ''}>
          3. {isBn ? 'জয়েন কোড ও ড্যাশবোর্ড' : 'Join Code & Dashboard'}
        </span>
      </div>

      {error && (
        <div className="mb-4">
          <InlineError message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {step === 'school' && (
        <form onSubmit={handleCreateSchool} className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {isBn ? 'আপনার স্কুল / প্রতিষ্ঠান তৈরি করুন' : 'Create your school'}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'স্কুলের লোগো ও প্রয়োজনীয় তথ্য দিন। সাবমিট করলেই একটি জয়েন কোড তৈরি হবে।'
                : 'Add your school logo and basic details. A join code will be generated immediately.'}
            </p>
          </div>

          {/* School Logo Picker */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <label
              htmlFor="onboard-school-logo"
              className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {isBn ? 'স্কুলের লোগো (ঐচ্ছিক)' : 'School logo (optional)'}
            </label>
            <div className="flex items-center gap-3.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                {logoPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreviewUrl}
                    alt={isBn ? 'স্কুলের লোগো প্রিভিউ' : 'School logo preview'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <School className="h-7 w-7 text-slate-400" aria-hidden="true" />
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2">
                <input
                  ref={fileInputRef}
                  id="onboard-school-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoChange}
                  disabled={isSaving}
                  className="sr-only"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {logoFile
                        ? isBn
                          ? 'লোগো পরিবর্তন করুন'
                          : 'Change logo'
                        : isBn
                          ? 'লোগো আপলোড করুন'
                          : 'Upload logo'}
                    </span>
                  </Button>
                  {logoFile && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isSaving}
                      onClick={handleRemoveLogo}
                      className="gap-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isBn ? 'সরান' : 'Remove'}</span>
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'PNG, JPG, WEBP বা SVG (সর্বোচ্চ ২ MB)'
                    : 'PNG, JPG, WEBP, or SVG up to 2 MB'}
                </p>
              </div>
            </div>
          </div>

          <Input
            id="onboard-school-name"
            label={isBn ? 'প্রতিষ্ঠানের নাম' : 'School / Institution name'}
            placeholder={isBn ? 'যেমন: সূর্যোদয় মডেল স্কুল' : 'e.g. Sunrise Model School'}
            value={schoolName}
            onChange={(event) => setSchoolName(event.target.value)}
            leftIcon={<Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isSaving}
            required
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              id="onboard-school-type"
              label={isBn ? 'প্রতিষ্ঠানের ধরন' : 'Institution type'}
              value={schoolType}
              onChange={(event) => {
                setSchoolType(event.target.value as 'SCHOOL' | 'COACHING_CENTER');
                setSelectedPlan(null);
                setPlanError(null);
              }}
              options={[
                { value: 'SCHOOL', label: isBn ? 'স্কুল' : 'School' },
                { value: 'COACHING_CENTER', label: isBn ? 'কোচিং সেন্টার' : 'Coaching center' },
              ]}
              disabled={isSaving}
            />
            <Input
              id="onboard-eiin"
              label={isBn ? 'EIIN / নিবন্ধন নম্বর' : 'EIIN / Reg. No (optional)'}
              placeholder={isBn ? 'যেমন: ১০৮৪২৫' : 'e.g. 108425'}
              value={eiinOrRegNo}
              onChange={(event) => setEiinOrRegNo(event.target.value)}
              leftIcon={<Hash className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              disabled={isSaving}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              id="onboard-phone"
              type="tel"
              inputMode="tel"
              label={isBn ? 'প্রতিষ্ঠানের ফোন নম্বর' : 'Official phone'}
              placeholder={isBn ? '০১XXXXXXXXX' : '01XXXXXXXXX'}
              value={effectiveContactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
              leftIcon={<Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              disabled={isSaving}
            />
            <Input
              id="onboard-email"
              type="email"
              label={isBn ? 'ইমেইল (ঐচ্ছিক)' : 'Official email (optional)'}
              placeholder="info@school.edu.bd"
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
              leftIcon={<Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              disabled={isSaving}
            />
          </div>

          <Input
            id="onboard-address"
            label={isBn ? 'প্রতিষ্ঠানের ঠিকানা' : 'School address'}
            placeholder={isBn ? 'যেমন: মিরপুর-১০, ঢাকা-১২১৬' : 'e.g. Mirpur-10, Dhaka-1216'}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            leftIcon={<MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isSaving}
          />

          <PricingPlanSelector
            institutionType={schoolType}
            plans={plans}
            selectedPlanId={selectedPlan?.id ?? null}
            onSelectPlan={(plan) => {
              setSelectedPlan(plan);
              setPlanError(null);
            }}
            isLoading={isLoadingPlans}
            errorMessage={planError}
            disabled={isSaving}
          />

          <Button type="submit" variant="primary" className="w-full" disabled={isSaving}>
            {isSaving
              ? isBn
                ? 'তৈরি হচ্ছে…'
                : 'Creating…'
              : isBn
                ? 'স্কুল তৈরি করুন ও কোড পান'
                : 'Create School & Generate Code'}
          </Button>
        </form>
      )}

      {step === 'payment' && pendingPayment && (
        <DemoPaymentPanel
          institutionName={createdInstitution?.name || schoolName}
          institutionLogoUrl={createdInstitution?.logo_url ?? logoPreviewUrl}
          institutionId={createdInstitution?.id}
          plan={pendingPayment.plan}
          reference={pendingPayment.reference}
          amount={pendingPayment.amount}
          currency={pendingPayment.currency}
          gateway={pendingPayment.gateway}
          onPaymentComplete={async (res) => {
            setCreatedInstitution(res.institution);
            setJoinCode(res.institution.code);
            setPendingPayment(null);
            await refreshSession();
            setStep('done');
          }}
        />
      )}

      {step === 'done' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {displayedLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={displayedLogoUrl}
                alt={createdInstitution?.name || schoolName}
                className="h-12 w-12 shrink-0 rounded-xl border border-emerald-200 object-cover dark:border-emerald-800"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Check className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">
                {createdInstitution?.name || schoolName}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'প্রতিষ্ঠান তৈরি হয়েছে! নিচের কোডটি সবার সাথে শেয়ার করুন।'
                  : 'Your school is ready! Share the join code below.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              {isBn ? 'প্রতিষ্ঠানের জয়েন কোড' : 'School join code'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="rounded-lg border border-emerald-200 bg-white px-3.5 py-2 font-mono text-base font-bold tracking-wide text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
                {joinCode}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopyCode}
                className="gap-1"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copiedCode ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কোড কপি' : 'Copy Code'}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopyInviteLink}
                className="gap-1"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>
                  {copiedLink
                    ? isBn
                      ? 'লিংক কপি হয়েছে'
                      : 'Link Copied'
                    : isBn
                      ? 'ইনভাইট লিংক'
                      : 'Copy Link'}
                </span>
              </Button>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-emerald-800/90 dark:text-emerald-300/90">
              {isBn
                ? 'শিক্ষার্থী, শিক্ষক ও স্টাফরা নিবন্ধনের সময় এই কোড ব্যবহার করে সরাসরি আপনার স্কুলে যুক্ত হতে পারবেন।'
                : 'Share this code with students, teachers, and staff so they can join your school during sign-up.'}
            </p>
          </div>

          {classCreatedName ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <Check className="h-4 w-4 text-emerald-600" />
              <span>
                {isBn
                  ? `ক্লাস তৈরি হয়েছে: ${classCreatedName}`
                  : `Class created: ${classCreatedName}`}
              </span>
            </div>
          ) : showOptionalClass ? (
            <form
              onSubmit={handleCreateClass}
              className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
            >
              <Input
                id="onboard-class-name"
                label={
                  schoolType === 'COACHING_CENTER'
                    ? isBn
                      ? 'প্রথম ব্যাচের নাম'
                      : 'First batch name'
                    : isBn
                      ? 'প্রথম ক্লাসের নাম'
                      : 'First class name'
                }
                placeholder={
                  schoolType === 'COACHING_CENTER'
                    ? isBn
                      ? 'যেমন: HSC পদার্থবিজ্ঞান ব্যাচ'
                      : 'e.g. HSC Physics Batch'
                    : isBn
                      ? 'যেমন: ষষ্ঠ শ্রেণি'
                      : 'e.g. Class 6'
                }
                value={className}
                onChange={(event) => setClassName(event.target.value)}
                leftIcon={<Users className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                disabled={isSavingClass}
                required
              />
              <div className="flex items-center gap-2">
                <Button type="submit" size="sm" variant="primary" disabled={isSavingClass}>
                  {isSavingClass
                    ? isBn
                      ? 'তৈরি হচ্ছে…'
                      : 'Creating…'
                    : isBn
                      ? 'ক্লাস যোগ করুন'
                      : 'Add Class'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isSavingClass}
                  onClick={() => setShowOptionalClass(false)}
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </Button>
              </div>
            </form>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5"
              onClick={() => setShowOptionalClass(true)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {schoolType === 'COACHING_CENTER'
                  ? isBn
                    ? 'ঐচ্ছিক: প্রথম ব্যাচ তৈরি করুন'
                    : 'Optional: Create first batch'
                  : isBn
                    ? 'ঐচ্ছিক: প্রথম ক্লাস তৈরি করুন'
                    : 'Optional: Create first class'}
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant="primary"
            className="w-full gap-2"
            onClick={() => router.replace('/dashboard')}
          >
            <School className="h-4 w-4" />
            {isBn ? 'ড্যাশবোর্ডে যান' : 'Go to dashboard'}
          </Button>
        </div>
      )}
    </div>
  );
}
