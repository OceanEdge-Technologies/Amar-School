'use client';

import React from 'react';
import Link from 'next/link';
import { User, Phone, Lock, Building, ArrowRight, ShieldCheck } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { InlineError } from '@/components/feedback/inline-error';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';
import { Role } from '@/types/roles';

export type RegistrationMode = 'create' | 'join';

export interface RegistrationFormData {
  fullNameBn: string;
  fullNameEn: string;
  phone: string;
  role: Role;
  mode: RegistrationMode;
  institutionId: string;
  institutionName: string;
  institutionType: 'SCHOOL' | 'COACHING_CENTER';
  pin: string;
  confirmPin: string;
}

export interface RegistrationFormProps {
  onSubmit?: (data: RegistrationFormData) => void | Promise<void>;
  isLoading?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  onLogin?: () => void;
  institutionOptions?: Array<{ value: string; label: string }>;
  initialValues?: Partial<RegistrationFormData>;
  lockPhone?: boolean;
  submitLabel?: string;
  className?: string;
  /** Shows a one-click test-data filler (used with ?demo=1 on staging). */
  showTestData?: boolean;
}

const BD_OPERATOR_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

export function RegistrationForm({
  onSubmit,
  isLoading = false,
  errorMessage,
  onClearError,
  onLogin,
  institutionOptions,
  initialValues,
  lockPhone = false,
  submitLabel,
  className,
  showTestData = false,
}: RegistrationFormProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const resolvedInstitutionOptions = institutionOptions ?? [];

  const [formData, setFormData] = React.useState<RegistrationFormData>(() => {
    const merged: RegistrationFormData = {
      fullNameBn: '',
      fullNameEn: '',
      phone: '',
      role: 'TEACHER',
      mode: resolvedInstitutionOptions.length > 0 ? 'join' : 'create',
      institutionId: resolvedInstitutionOptions[0]?.value ?? '',
      institutionName: '',
      institutionType: 'SCHOOL',
      pin: '',
      confirmPin: '',
      ...initialValues,
    };
    // Guard against query/draft values that are empty or the literal string
    // "undefined" (which can happen when a stale link is shared).
    if (
      !merged.role ||
      !['TEACHER', 'AUTHORIZED_STAFF', 'STUDENT', 'HEAD_TEACHER', 'COACHING_DIRECTOR'].includes(
        merged.role,
      )
    ) {
      merged.role = 'TEACHER';
    }
    if (merged.mode !== 'create' && merged.mode !== 'join') {
      merged.mode = resolvedInstitutionOptions.length > 0 ? 'join' : 'create';
    }
    if (merged.institutionType !== 'COACHING_CENTER') {
      merged.institutionType = 'SCHOOL';
    }
    merged.institutionName = merged.institutionName || '';
    if (merged.mode === 'create') {
      merged.role =
        merged.institutionType === 'COACHING_CENTER' ? 'COACHING_DIRECTOR' : 'HEAD_TEACHER';
    } else if (merged.role === 'HEAD_TEACHER' || merged.role === 'COACHING_DIRECTOR') {
      merged.role = 'TEACHER';
    }
    if (!merged.institutionId) {
      merged.institutionId = resolvedInstitutionOptions[0]?.value ?? '';
    }
    return merged;
  });

  const [errors, setErrors] = React.useState<Partial<Record<keyof RegistrationFormData, string>>>(
    {},
  );
  const [testPhoneCopied, setTestPhoneCopied] = React.useState(false);

  const fillTestData = () => {
    // Valid Bangladeshi mobile number: 017 + 8 random digits.
    const digits = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).join('');
    const phone = `017${digits}`;
    const isCreateMode = formData.mode === 'create';
    const roleName: Record<string, { bn: string; en: string }> = {
      TEACHER: { bn: 'টেস্ট শিক্ষক', en: 'Test Teacher' },
      AUTHORIZED_STAFF: { bn: 'টেস্ট স্টাফ', en: 'Test Staff' },
      STUDENT: { bn: 'টেস্ট শিক্ষার্থী', en: 'Test Student' },
      HEAD_TEACHER: { bn: 'টেস্ট প্রধান শিক্ষক', en: 'Test Head Teacher' },
      COACHING_DIRECTOR: { bn: 'টেস্ট পরিচালক', en: 'Test Director' },
    };
    const names = roleName[formData.role] ?? roleName.TEACHER;

    setFormData((prev) => ({
      ...prev,
      fullNameBn: names.bn,
      fullNameEn: names.en,
      phone: lockPhone ? prev.phone : phone,
      role: isCreateMode ? 'HEAD_TEACHER' : prev.role,
      pin: '246810',
      confirmPin: '246810',
      institutionName: isCreateMode ? 'টেস্ট স্কুল' : prev.institutionName,
      institutionType: isCreateMode ? 'SCHOOL' : prev.institutionType,
    }));
    setErrors({});
    setTestPhoneCopied(false);
  };

  const copyTestPhone = async () => {
    try {
      await navigator.clipboard.writeText(formData.phone);
      setTestPhoneCopied(true);
    } catch {
      setTestPhoneCopied(false);
    }
  };

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof RegistrationFormData, string>> = {};

    if (!formData.fullNameBn.trim()) {
      newErrors.fullNameBn = isBn ? 'বাংলায় পূর্ণ নাম দিন' : 'Bangla name is required';
    }

    if (!formData.fullNameEn.trim()) {
      newErrors.fullNameEn = isBn ? 'ইংরেজিতে পূর্ণ নাম দিন' : 'English name is required';
    }

    // Phone validation
    const cleanedPhone = formData.phone.replace(/\D/g, '');
    let normalizedPhone = cleanedPhone;
    if (cleanedPhone.startsWith('880')) {
      normalizedPhone = cleanedPhone.slice(2);
    }
    if (
      normalizedPhone.length !== 11 ||
      !BD_OPERATOR_PREFIXES.includes(normalizedPhone.slice(0, 3))
    ) {
      newErrors.phone = dict.auth.invalidPhone;
    }

    // PIN validation
    if (!/^\d{6}$/.test(formData.pin)) {
      newErrors.pin = dict.auth.invalidPin;
    } else if (new Set(formData.pin).size === 1) {
      newErrors.pin = isBn
        ? 'পিনে একই সংখ্যা বারবার ব্যবহার করা যাবে না (যেমন ১১১১১১)।'
        : 'PIN cannot repeat the same digit (e.g. 111111).';
    } else if ('0123456789'.includes(formData.pin) || '9876543210'.includes(formData.pin)) {
      newErrors.pin = isBn
        ? 'পিনটি ক্রমিক সংখ্যা হতে পারবে না (যেমন ১২৩৪৫৬)। অন্য পিন দিন।'
        : 'PIN cannot be sequential (e.g. 123456). Choose a different PIN.';
    }

    if (formData.mode === 'create') {
      if (formData.institutionName.trim().length < 2) {
        newErrors.institutionName = isBn
          ? 'প্রতিষ্ঠানের নাম লিখুন'
          : 'Please enter the institution name';
      }
    } else if (!formData.institutionId) {
      newErrors.institutionId = isBn ? 'প্রতিষ্ঠান নির্বাচন করুন' : 'Please select an institution';
    }

    // Confirm PIN validation
    if (formData.pin !== formData.confirmPin) {
      newErrors.confirmPin = dict.auth.pinMismatch;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError?.();

    if (!validate()) {
      return;
    }

    if (onSubmit) {
      await onSubmit(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cn('space-y-4', className)} noValidate>
      {/* Top Error Alert */}
      {errorMessage && (
        <InlineError
          message={errorMessage}
          onDismiss={onClearError}
          dismissLabel={dict.common.cancel}
        />
      )}

      {/* Test data helper (staging only, enabled with ?demo=1) */}
      {showTestData && (
        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                {isBn ? 'টেস্ট মোড' : 'Test mode'}
              </p>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                {isBn
                  ? 'এক ক্লিকে নাম, ফোন ও পিন বসান।'
                  : 'Fill name, phone and PIN in one click.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={fillTestData}
                disabled={isLoading}
              >
                {isBn ? 'ডেমো ডেটা বসান' : 'Fill test data'}
              </Button>
              {formData.phone && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void copyTestPhone()}
                  disabled={isLoading}
                >
                  {testPhoneCopied
                    ? isBn
                      ? 'কপি হয়েছে'
                      : 'Copied'
                    : isBn
                      ? 'ফোন কপি'
                      : 'Copy phone'}
                </Button>
              )}
            </div>
          </div>
          {formData.phone && (
            <p className="mt-2 font-mono text-xs text-amber-900 dark:text-amber-200">
              {formData.phone} <span className="font-sans">• PIN 246810</span>
            </p>
          )}
        </div>
      )}

      {/* Full Name (Bangla) */}
      <div>
        <Input
          id="reg-name-bn"
          label={dict.auth.fullNameBn}
          placeholder="যেমন: মোঃ আব্দুল করিম"
          value={formData.fullNameBn}
          onChange={(e) => {
            setFormData({ ...formData, fullNameBn: e.target.value });
            if (errors.fullNameBn) setErrors({ ...errors, fullNameBn: undefined });
          }}
          leftIcon={<User className="h-4 w-4 text-slate-400" aria-hidden="true" />}
          error={errors.fullNameBn}
          disabled={isLoading}
          required
        />
      </div>

      {/* Full Name (English) */}
      <div>
        <Input
          id="reg-name-en"
          label={dict.auth.fullNameEn}
          placeholder="e.g. Md. Abdul Karim"
          value={formData.fullNameEn}
          onChange={(e) => {
            setFormData({ ...formData, fullNameEn: e.target.value });
            if (errors.fullNameEn) setErrors({ ...errors, fullNameEn: undefined });
          }}
          leftIcon={<User className="h-4 w-4 text-slate-400" aria-hidden="true" />}
          error={errors.fullNameEn}
          disabled={isLoading}
          required
        />
      </div>

      {/* Mobile Number */}
      <div>
        <Input
          id="reg-phone"
          type="tel"
          inputMode="tel"
          label={dict.auth.phoneLabel}
          placeholder={dict.auth.phonePlaceholder}
          value={formData.phone}
          onChange={(e) => {
            setFormData({ ...formData, phone: e.target.value });
            if (errors.phone) setErrors({ ...errors, phone: undefined });
          }}
          leftIcon={<Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />}
          error={errors.phone}
          disabled={isLoading || lockPhone}
          helperText={
            lockPhone
              ? isBn
                ? 'এই নম্বরটি OTP দিয়ে যাচাই করা হয়েছে।'
                : 'This number was verified with OTP.'
              : undefined
          }
          required
        />
      </div>

      {/* Onboarding path: create a new institution or join an existing one */}
      <div className="space-y-2">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {isBn ? 'আপনি কী করতে চান?' : 'How do you want to start?'}
        </span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setFormData({
                ...formData,
                mode: 'create',
                role:
                  formData.institutionType === 'COACHING_CENTER'
                    ? 'COACHING_DIRECTOR'
                    : 'HEAD_TEACHER',
              });
              setErrors({});
            }}
            className={cn(
              'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition',
              formData.mode === 'create'
                ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500 dark:border-emerald-500 dark:bg-emerald-950/40'
                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900',
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Building className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {isBn ? 'নতুন প্রতিষ্ঠান তৈরি' : 'Create institution'}
            </span>
            <span className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              {isBn
                ? 'স্কুল বা কোচিং সেন্টার খুলুন — আপনি প্রধান শিক্ষক/পরিচালক হবেন।'
                : 'Open a school or coaching center. You become its Head Teacher / Director.'}
            </span>
          </button>

          <button
            type="button"
            disabled={isLoading || resolvedInstitutionOptions.length === 0}
            onClick={() => {
              setFormData({
                ...formData,
                mode: 'join',
                role:
                  formData.role === 'HEAD_TEACHER' || formData.role === 'COACHING_DIRECTOR'
                    ? 'TEACHER'
                    : formData.role,
              });
              setErrors({});
            }}
            className={cn(
              'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50',
              formData.mode === 'join'
                ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500 dark:border-emerald-500 dark:bg-emerald-950/40'
                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900',
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <User className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {isBn ? 'বিদ্যমান প্রতিষ্ঠানে যোগ দিন' : 'Join an institution'}
            </span>
            <span className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              {isBn
                ? 'শিক্ষক, স্টাফ বা শিক্ষার্থী হিসেবে অনুমোদনের অনুরোধ পাঠান।'
                : 'Send an approval request as a teacher, staff member or student.'}
            </span>
          </button>
        </div>
        {resolvedInstitutionOptions.length === 0 && (
          <p className="text-[11px] text-amber-700 dark:text-amber-400">
            {isBn
              ? 'এখনো কোনো প্রতিষ্ঠান নেই। প্রথম প্রতিষ্ঠানটি আপনি তৈরি করতে পারেন।'
              : 'No institutions exist yet. You can create the first one.'}
          </p>
        )}
      </div>

      {formData.mode === 'create' ? (
        <>
          <div>
            <Input
              id="reg-institution-name"
              label={isBn ? 'প্রতিষ্ঠানের নাম' : 'Institution name'}
              placeholder={isBn ? 'যেমন: সূর্যোদয় মডেল স্কুল' : 'e.g. Sunrise Model School'}
              value={formData.institutionName}
              onChange={(e) => {
                setFormData({ ...formData, institutionName: e.target.value });
                if (errors.institutionName) setErrors({ ...errors, institutionName: undefined });
              }}
              leftIcon={<Building className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              error={errors.institutionName}
              disabled={isLoading}
              required
            />
          </div>

          <div>
            <Select
              id="reg-institution-type"
              label={isBn ? 'প্রতিষ্ঠানের ধরন' : 'Institution type'}
              value={formData.institutionType}
              onChange={(e) => {
                const nextType = e.target.value as 'SCHOOL' | 'COACHING_CENTER';
                setFormData({
                  ...formData,
                  institutionType: nextType,
                  role: nextType === 'COACHING_CENTER' ? 'COACHING_DIRECTOR' : 'HEAD_TEACHER',
                });
              }}
              options={[
                { value: 'SCHOOL', label: isBn ? 'স্কুল' : 'School' },
                { value: 'COACHING_CENTER', label: isBn ? 'কোচিং সেন্টার' : 'Coaching center' },
              ]}
              disabled={isLoading}
            />
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {formData.role === 'COACHING_DIRECTOR'
                ? isBn
                  ? 'আপনি পরিচালক হিসেবে সক্রিয় হবেন'
                  : 'You will be the Coaching Director'
                : isBn
                  ? 'আপনি প্রধান শিক্ষক হিসেবে সক্রিয় হবেন'
                  : 'You will be the Head Teacher'}
            </span>
            <p className="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
              {isBn
                ? 'তৈরির পরই ড্যাশবোর্ড ব্যবহার করতে পারবেন। শিক্ষক/শিক্ষার্থীরা যোগ দেওয়ার অনুরোধ পাঠাবে।'
                : 'Your dashboard is available immediately. Teachers and students can request to join.'}
            </p>
          </div>
        </>
      ) : (
        <>
          <div>
            <Select
              id="reg-institution"
              label={dict.auth.institutionLabel}
              value={formData.institutionId}
              onChange={(e) => {
                setFormData({ ...formData, institutionId: e.target.value });
                if (errors.institutionId) setErrors({ ...errors, institutionId: undefined });
              }}
              options={resolvedInstitutionOptions}
              error={errors.institutionId}
              disabled={isLoading}
              required
            />
          </div>

          <div>
            <Select
              id="reg-role"
              label={dict.auth.roleLabel}
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value as Role })}
              options={[
                { value: 'TEACHER', label: `${dict.roles.TEACHER} (Teacher)` },
                { value: 'AUTHORIZED_STAFF', label: `${dict.roles.AUTHORIZED_STAFF} (Staff)` },
                { value: 'STUDENT', label: `${dict.roles.STUDENT} (Student)` },
              ]}
              disabled={isLoading}
            />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            {isBn
              ? 'অনুরোধ পাঠানোর পর প্রতিষ্ঠানের প্রধান শিক্ষক অনুমোদন করলে সব ফিচার চালু হবে।'
              : 'After you send the request, the institution head must approve it before full features unlock.'}
          </div>
        </>
      )}

      {/* 6-Digit PIN */}
      <div>
        <Input
          id="reg-pin"
          type="password"
          inputMode="numeric"
          maxLength={6}
          label={dict.auth.pinLabel}
          placeholder={dict.auth.pinPlaceholder}
          value={formData.pin}
          onChange={(e) => {
            const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
            setFormData({ ...formData, pin: clean });
            if (errors.pin) setErrors({ ...errors, pin: undefined });
          }}
          leftIcon={<Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />}
          error={errors.pin}
          helperText={
            isBn
              ? '৬ সংখ্যার পিন। ১২৩৪৫৬ বা ১১১১১১-এর মতো সহজ পিন ব্যবহার করবেন না।'
              : '6-digit PIN. Do not use simple PINs like 123456 or 111111.'
          }
          disabled={isLoading}
          required
        />
      </div>

      {/* Confirm 6-Digit PIN */}
      <div>
        <Input
          id="reg-confirm-pin"
          type="password"
          inputMode="numeric"
          maxLength={6}
          label={dict.auth.confirmPinLabel}
          placeholder={dict.auth.confirmPinPlaceholder}
          value={formData.confirmPin}
          onChange={(e) => {
            const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
            setFormData({ ...formData, confirmPin: clean });
            if (errors.confirmPin) setErrors({ ...errors, confirmPin: undefined });
          }}
          leftIcon={<Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />}
          error={errors.confirmPin}
          disabled={isLoading}
          required
        />
      </div>

      {/* Submit Button */}
      <div className="pt-2">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isLoading}
          className="h-11 w-full text-base font-semibold shadow-md"
        >
          <span>{submitLabel ?? dict.auth.registerButton}</span>
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {/* Sign In Callout */}
      <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <span>{dict.auth.haveAccount} </span>
        {onLogin ? (
          <button
            type="button"
            onClick={onLogin}
            className="ml-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            {dict.auth.loginNow}
          </button>
        ) : (
          <Link
            href="/login"
            className="ml-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            {dict.auth.loginNow}
          </Link>
        )}
      </div>
    </form>
  );
}
