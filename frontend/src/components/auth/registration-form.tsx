'use client';

import React from 'react';
import Link from 'next/link';
import {
  User,
  Phone,
  Lock,
  Building,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { InlineError } from '@/components/feedback/inline-error';
import { useI18n } from '@/lib/i18n/context';
import { cn, resolveMediaUrl } from '@/lib/utils';
import { Role } from '@/types/roles';
import type { JoinCodeLookupResponse } from '@/lib/api/institution-service';

export type RegistrationMode = 'create' | 'join';

export interface RegistrationFormData {
  fullNameBn: string;
  fullNameEn: string;
  phone: string;
  role: Role;
  mode: RegistrationMode;
  schoolCode: string;
  pin: string;
}

const LEADER_ROLES: Role[] = ['HEAD_TEACHER', 'COACHING_DIRECTOR'];
const REGISTRABLE_ROLES: Role[] = [
  'HEAD_TEACHER',
  'COACHING_DIRECTOR',
  'TEACHER',
  'AUTHORIZED_STAFF',
  'STUDENT',
];

function isLeaderRole(role: Role): boolean {
  return LEADER_ROLES.includes(role);
}

export interface RegistrationFormProps {
  onSubmit?: (data: RegistrationFormData) => void | Promise<void>;
  isLoading?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  onLogin?: () => void;
  initialValues?: Partial<RegistrationFormData>;
  lockPhone?: boolean;
  submitLabel?: string;
  schoolPreview?: JoinCodeLookupResponse | null;
  schoolLookupError?: string | null;
  isLookingUpSchool?: boolean;
  onSchoolCodeChange?: (code: string) => void;
  className?: string;
}

const BD_OPERATOR_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

export function RegistrationForm({
  onSubmit,
  isLoading = false,
  errorMessage,
  onClearError,
  onLogin,
  initialValues,
  lockPhone = false,
  submitLabel,
  schoolPreview = null,
  schoolLookupError = null,
  isLookingUpSchool = false,
  onSchoolCodeChange,
  className,
}: RegistrationFormProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const [formData, setFormData] = React.useState<RegistrationFormData>(() => {
    const merged: RegistrationFormData = {
      fullNameBn: '',
      fullNameEn: '',
      phone: '',
      role: 'HEAD_TEACHER',
      mode: 'create',
      schoolCode: '',
      pin: '',
      ...initialValues,
    };
    if (!merged.role || !REGISTRABLE_ROLES.includes(merged.role)) {
      merged.role = 'HEAD_TEACHER';
    }
    merged.mode = isLeaderRole(merged.role) ? 'create' : 'join';
    merged.schoolCode = merged.schoolCode || '';
    return merged;
  });

  const [errors, setErrors] = React.useState<Partial<Record<keyof RegistrationFormData, string>>>(
    {},
  );
  const [showPin, setShowPin] = React.useState(false);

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

    if (isLeaderRole(formData.role)) {
      // Leaders create their institution during onboarding after sign-up.
    } else if (!formData.schoolCode.trim()) {
      newErrors.schoolCode = isBn
        ? 'প্রতিষ্ঠানের জয়েন কোড লিখুন'
        : 'Please enter the school join code';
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

      {/* Role */}
      <div>
        <Select
          id="reg-role"
          label={isBn ? 'আপনি কে?' : 'Who are you?'}
          value={formData.role}
          onChange={(e) => {
            const nextRole = e.target.value as Role;
            setFormData({
              ...formData,
              role: nextRole,
              mode: isLeaderRole(nextRole) ? 'create' : 'join',
            });
            setErrors({});
          }}
          options={[
            {
              value: 'HEAD_TEACHER',
              label: isBn ? 'প্রধান শিক্ষক (স্কুল)' : 'Head Teacher (School)',
            },
            {
              value: 'COACHING_DIRECTOR',
              label: isBn ? 'পরিচালক (কোচিং সেন্টার)' : 'Coaching Director',
            },
            { value: 'TEACHER', label: isBn ? 'শিক্ষক' : 'Teacher' },
            {
              value: 'AUTHORIZED_STAFF',
              label: isBn ? 'স্টাফ / অফিস সহকারী' : 'Staff (Authorized Staff)',
            },
            { value: 'STUDENT', label: isBn ? 'শিক্ষার্থী' : 'Student' },
          ]}
          disabled={isLoading}
        />
      </div>

      {isLeaderRole(formData.role) ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {formData.role === 'COACHING_DIRECTOR'
              ? isBn
                ? 'আপনি পরিচালক হিসেবে অ্যাকাউন্ট খুলছেন'
                : 'You are signing up as a Coaching Director'
              : isBn
                ? 'আপনি প্রধান শিক্ষক হিসেবে অ্যাকাউন্ট খুলছেন'
                : 'You are signing up as a Head Teacher'}
          </span>
          <p className="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
            {isBn
              ? 'অ্যাকাউন্ট তৈরি হলে আপনি নিজের প্রতিষ্ঠান ও প্রথম ক্লাস তৈরি করবেন, তারপর ড্যাশবোর্ডে যাবেন।'
              : 'After your account is created you will set up your institution and first class, then go to the dashboard.'}
          </p>
        </div>
      ) : (
        <>
          <div>
            <Input
              id="reg-school-code"
              label={isBn ? 'প্রতিষ্ঠানের জয়েন কোড' : 'School join code'}
              placeholder={isBn ? 'যেমন: sunrise-k7m4' : 'e.g. sunrise-k7m4'}
              value={formData.schoolCode}
              onChange={(e) => {
                const nextCode = e.target.value;
                setFormData({ ...formData, schoolCode: nextCode });
                if (errors.schoolCode) setErrors({ ...errors, schoolCode: undefined });
                onSchoolCodeChange?.(nextCode);
              }}
              leftIcon={<Building className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              error={errors.schoolCode || schoolLookupError || undefined}
              helperText={
                isBn
                  ? 'আপনার প্রতিষ্ঠানের প্রধান শিক্ষক/পরিচালকের কাছ থেকে কোডটি নিন।'
                  : 'Get this code from your school head teacher or director.'
              }
              disabled={isLoading}
              required
            />
            {isLookingUpSchool && (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                {isBn ? 'প্রতিষ্ঠানের কোড যাচাই করা হচ্ছে…' : 'Checking school code…'}
              </p>
            )}
            {!isLookingUpSchool && schoolPreview && (
              <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                {resolveMediaUrl(schoolPreview.logo_url) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolveMediaUrl(schoolPreview.logo_url)!}
                    alt={schoolPreview.name}
                    className="h-8 w-8 rounded-lg border border-emerald-200 object-cover dark:border-emerald-800"
                  />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    {schoolPreview.name}
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    {isBn ? 'প্রতিষ্ঠান পাওয়া গেছে' : 'School verified'}
                  </p>
                </div>
              </div>
            )}
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            {isBn
              ? 'সঠিক কোড দিলে আপনি সাথে সাথেই প্রতিষ্ঠানে যুক্ত হবেন — অনুমোদনের অপেক্ষা করতে হবে না।'
              : 'With a valid code you join the institution immediately — no approval wait.'}
          </div>
        </>
      )}

      {/* 6-Digit PIN */}
      <div>
        <Input
          id="reg-pin"
          type={showPin ? 'text' : 'password'}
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
          rightIcon={
            <button
              type="button"
              onClick={() => setShowPin((prev) => !prev)}
              aria-label={showPin ? dict.auth.hidePin : dict.auth.showPin}
              className="rounded p-1 text-slate-400 hover:text-slate-600 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:hover:text-slate-200"
            >
              {showPin ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          }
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
