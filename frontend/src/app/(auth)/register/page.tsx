'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RegistrationForm, RegistrationFormData } from '@/components/auth/registration-form';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { institutionService, JoinCodeLookupResponse } from '@/lib/api/institution-service';
import { isApiError } from '@/lib/api/errors';
import { useSession } from '@/lib/session/session-context';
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
  const { login } = useSession();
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
  const [schoolPreview, setSchoolPreview] = React.useState<JoinCodeLookupResponse | null>(null);
  const [schoolLookupError, setSchoolLookupError] = React.useState<string | null>(null);
  const [isLookingUpSchool, setIsLookingUpSchool] = React.useState(false);
  const lookupTimerRef = React.useRef<number | null>(null);

  const lookupSchoolCode = React.useCallback(
    async (rawCode: string): Promise<JoinCodeLookupResponse | null> => {
      const code = rawCode.trim();
      if (!code) {
        setSchoolPreview(null);
        setSchoolLookupError(null);
        return null;
      }
      setIsLookingUpSchool(true);
      setSchoolLookupError(null);
      try {
        const found = await institutionService.lookupByJoinCode(code);
        setSchoolPreview(found);
        return found;
      } catch {
        setSchoolPreview(null);
        setSchoolLookupError(
          isBn
            ? 'এই জয়েন কোডে কোনো প্রতিষ্ঠান পাওয়া যায়নি। প্রধান শিক্ষকের কাছ থেকে সঠিক কোড নিন।'
            : 'No school found with this join code. Please check with your head teacher.',
        );
        return null;
      } finally {
        setIsLookingUpSchool(false);
      }
    },
    [isBn],
  );

  const handleSchoolCodeChange = React.useCallback(
    (rawCode: string) => {
      if (lookupTimerRef.current) {
        window.clearTimeout(lookupTimerRef.current);
      }
      const trimmed = rawCode.trim();
      if (!trimmed || trimmed.length < 3) {
        setSchoolPreview(null);
        setSchoolLookupError(null);
        return;
      }
      lookupTimerRef.current = window.setTimeout(() => {
        void lookupSchoolCode(trimmed);
      }, 350);
    },
    [lookupSchoolCode],
  );

  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem('amar_school_registration_draft');
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setDraft(JSON.parse(raw) as Partial<RegistrationFormData>);
    } catch {
      // Ignore unavailable session storage.
    }
    return () => {
      if (lookupTimerRef.current) {
        window.clearTimeout(lookupTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    const initialCode = (querySchoolCode || draft?.schoolCode || '').trim();
    if (initialCode.length < 3) return;
    let cancelled = false;
    institutionService
      .lookupByJoinCode(initialCode)
      .then((found) => {
        if (cancelled) return;
        setSchoolPreview(found);
        setSchoolLookupError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setSchoolPreview(null);
        setSchoolLookupError(
          isBn
            ? 'এই জয়েন কোডে কোনো প্রতিষ্ঠান পাওয়া যায়নি। প্রধান শিক্ষকের কাছ থেকে সঠিক কোড নিন।'
            : 'No school found with this join code. Please check with your head teacher.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, [querySchoolCode, draft?.schoolCode, isBn]);

  const handleRegister = async (data: RegistrationFormData) => {
    setIsLoading(true);
    setErrorMessage(null);

    const isLeader = data.role === 'HEAD_TEACHER' || data.role === 'COACHING_DIRECTOR';
    const name = data.fullNameBn || data.fullNameEn || 'ব্যবহারকারী';

    try {
      if (!verificationToken) {
        if (!isLeader) {
          const matchedSchool = await lookupSchoolCode(data.schoolCode);
          if (!matchedSchool) {
            setIsLoading(false);
            return;
          }
        }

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
      // school after signing in; students, teachers & staff join with the school code).
      await authService.register({
        phone_number: data.phone,
        pin: data.pin,
        name,
        name_bn: data.fullNameBn.trim(),
        name_en: data.fullNameEn.trim(),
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

      // Sign in automatically so the head teacher goes straight to school creation
      // and students/teachers/staff go straight to their dashboard.
      try {
        const loginRes = await login(data.phone, data.pin);
        const hasActiveMembership = (loginRes.memberships || []).some(
          (membership) => membership.status === 'ACTIVE',
        );
        router.push(hasActiveMembership ? '/dashboard' : '/onboarding');
      } catch {
        router.push(`/login?registered=1&phone=${encodeURIComponent(data.phone)}`);
      }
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
        submitLabel={
          verificationToken
            ? isBn
              ? 'অ্যাকাউন্ট তৈরি করুন'
              : 'Create Account'
            : isBn
              ? 'OTP পাঠান'
              : 'Send OTP'
        }
        schoolPreview={schoolPreview}
        schoolLookupError={schoolLookupError}
        isLookingUpSchool={isLookingUpSchool}
        onSchoolCodeChange={handleSchoolCodeChange}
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
