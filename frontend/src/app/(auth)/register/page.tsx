'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RegistrationForm, RegistrationFormData } from '@/components/auth/registration-form';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { isApiError } from '@/lib/api/errors';
import { Role } from '@/types/roles';

const REGISTRABLE_ROLES: Role[] = [
  'HEAD_TEACHER',
  'COACHING_DIRECTOR',
  'TEACHER',
  'AUTHORIZED_STAFF',
  'STUDENT',
];

function RegisterContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBn = locale === 'bn';

  const verificationToken = searchParams?.get('token') || undefined;
  const verifiedPhone = searchParams?.get('phone') || '';
  const rawQueryRole = searchParams?.get('role');
  const queryRole: Role | undefined =
    rawQueryRole && REGISTRABLE_ROLES.includes(rawQueryRole as Role)
      ? (rawQueryRole as Role)
      : undefined;
  const querySchoolCode = searchParams?.get('school_code') || '';

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<Partial<RegistrationFormData> | null>(null);

  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem('amar_school_registration_draft');
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setDraft(JSON.parse(raw) as Partial<RegistrationFormData>);
    } catch {
      // Ignore unavailable session storage.
    }
  }, []);

  const handleRegister = async (data: RegistrationFormData) => {
    setIsLoading(true);
    setErrorMessage(null);

    const isLeader = data.role === 'HEAD_TEACHER' || data.role === 'COACHING_DIRECTOR';
    const name = data.fullNameBn || data.fullNameEn || 'ব্যবহারকারী';

    try {
      if (!verificationToken) {
        // Step 1: verify the phone number with an SMS OTP before registration.
        try {
          sessionStorage.setItem(
            'amar_school_registration_draft',
            JSON.stringify({
              fullNameBn: data.fullNameBn,
              fullNameEn: data.fullNameEn,
              role: data.role,
              schoolCode: data.schoolCode,
            }),
          );
        } catch {
          // Ignore unavailable session storage.
        }
        const otpResponse = await authService.requestOtp({
          phone_number: data.phone,
          purpose: 'REGISTRATION',
        });
        const challengeId = otpResponse.data?.challenge_id;
        if (otpResponse.data?.dev_otp_code) {
          try {
            sessionStorage.setItem(
              'amar_school_dev_otp',
              JSON.stringify({ phone: data.phone, code: otpResponse.data.dev_otp_code }),
            );
          } catch {
            // Ignore unavailable session storage.
          }
        }
        const params = new URLSearchParams({
          phone: data.phone,
          purpose: 'REGISTRATION',
        });
        if (challengeId) params.set('challenge_id', challengeId);
        params.set('role', data.role);
        if (!isLeader && data.schoolCode.trim()) {
          params.set('school_code', data.schoolCode.trim());
        }
        if (otpResponse.data?.cooldown_remaining_seconds !== undefined) {
          params.set('cooldown', String(otpResponse.data.cooldown_remaining_seconds));
        }
        if (otpResponse.data?.attempts_exhausted) {
          params.set('notice', 'exhausted');
        }
        router.push(`/verify-otp?${params.toString()}`);
        return;
      }

      // Step 2: OTP verified — create the account (leaders onboard their
      // institution after signing in; everyone else joins with a school code).
      await authService.register({
        phone_number: data.phone,
        pin: data.pin,
        name,
        role: data.role,
        mode: isLeader ? 'create' : 'join',
        institution_code: isLeader ? undefined : data.schoolCode.trim().toLowerCase(),
        verification_token: verificationToken,
      });

      try {
        sessionStorage.removeItem('amar_school_registration_draft');
      } catch {
        // Ignore unavailable session storage.
      }

      router.push(`/login?registered=1&phone=${encodeURIComponent(data.phone)}`);
    } catch (err: unknown) {
      if (isApiError(err)) {
        if (err.status === 429) {
          setErrorMessage(
            (isBn
              ? 'অনেকবার অনুরোধ করা হয়েছে। অনুগ্রহ করে {seconds} সেকেন্ড অপেক্ষা করুন। আগে কোনো কোড পেয়ে থাকলে সেটি এখনই ব্যবহার করতে পারেন।'
              : 'Too many requests. Please wait {seconds} seconds. If you already received a code, you can still use it.'
            ).replace('{seconds}', String(err.retryAfterSeconds || 300)),
          );
        } else {
          const fieldMessage = Object.values(err.details || {})
            .flat()
            .filter(Boolean)
            .join(' ');
          setErrorMessage(fieldMessage || err.getUserMessage(isBn ? 'bn' : 'en'));
        }
      } else {
        setErrorMessage(
          isBn
            ? 'নিবন্ধন সম্পন্ন করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
            : 'Registration failed. Please try again.',
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="mb-6 space-y-1 text-center">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {dict.auth.registerTitle}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{dict.auth.registerSubtitle}</p>
      </div>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
        {verificationToken
          ? isBn
            ? 'ধাপ ২/২: মোবাইল নম্বর যাচাই সম্পন্ন। পিন দিয়ে অ্যাকাউন্ট তৈরি করুন।'
            : 'Step 2 of 2: phone verified. Set your PIN to create your account.'
          : isBn
            ? 'ধাপ ১/২: তথ্য পূরণ করে “OTP পাঠান” চাপুন। SMS কোড যাচাইয়ের পর অ্যাকাউন্ট তৈরি হবে।'
            : 'Step 1 of 2: fill in your details and press “Send OTP”. Your account is created after the SMS code is verified.'}
      </div>

      <RegistrationForm
        onSubmit={handleRegister}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onClearError={() => setErrorMessage(null)}
        initialValues={{
          ...(draft ?? {}),
          phone: verifiedPhone,
          role: queryRole || draft?.role || 'HEAD_TEACHER',
          schoolCode: querySchoolCode || draft?.schoolCode || '',
        }}
        lockPhone={Boolean(verificationToken)}
        submitLabel={verificationToken ? undefined : isBn ? 'OTP পাঠান' : 'Send OTP'}
      />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-center text-xs text-slate-400">Loading...</div>}
    >
      <RegisterContent />
    </React.Suspense>
  );
}
