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

export interface RegistrationFormData {
  fullNameBn: string;
  fullNameEn: string;
  phone: string;
  role: Role;
  institutionId: string;
  pin: string;
  confirmPin: string;
}

export interface RegistrationFormProps {
  onSubmit?: (data: RegistrationFormData) => void | Promise<void>;
  isLoading?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  onLogin?: () => void;
  className?: string;
}

const BD_OPERATOR_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

export function RegistrationForm({
  onSubmit,
  isLoading = false,
  errorMessage,
  onClearError,
  onLogin,
  className,
}: RegistrationFormProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const [formData, setFormData] = React.useState<RegistrationFormData>({
    fullNameBn: '',
    fullNameEn: '',
    phone: '',
    role: 'TEACHER',
    institutionId: 'inst-001',
    pin: '',
    confirmPin: '',
  });

  const [errors, setErrors] = React.useState<Partial<Record<keyof RegistrationFormData, string>>>(
    {},
  );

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
          disabled={isLoading}
          required
        />
      </div>

      {/* Institution Selection */}
      <div>
        <Select
          id="reg-institution"
          label={dict.auth.institutionLabel}
          value={formData.institutionId}
          onChange={(e) => setFormData({ ...formData, institutionId: e.target.value })}
          options={[
            { value: 'inst-001', label: 'আদর্শ উচ্চ বিদ্যালয় (Adarsha High School)' },
            { value: 'inst-002', label: 'অগ্রণী একাডেমি (Agrani Academy)' },
            { value: 'inst-003', label: 'উচ্চতর গণিত ও বিজ্ঞান কোচিং (Coaching Center)' },
          ]}
          disabled={isLoading}
        />
      </div>

      {/* Role Selection */}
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
            { value: 'HEAD_TEACHER', label: `${dict.roles.HEAD_TEACHER} (Head Teacher)` },
            {
              value: 'COACHING_DIRECTOR',
              label: `${dict.roles.COACHING_DIRECTOR} (Coaching Director)`,
            },
          ]}
          disabled={isLoading}
        />
      </div>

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
          <span>{dict.auth.registerButton}</span>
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
