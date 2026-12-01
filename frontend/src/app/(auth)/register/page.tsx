'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RegistrationForm, RegistrationFormData } from '@/components/auth/registration-form';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { apiClient } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import { InstitutionRecord } from '@/lib/api/types';
import { Role } from '@/types/roles';

function RegisterContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBn = locale === 'bn';

  const verificationToken = searchParams?.get('token') || undefined;
  const verifiedPhone = searchParams?.get('phone') || '';
  const queryInstitutionId = searchParams?.get('institution_id') || '';
  const queryInstitutionName = searchParams?.get('institution_name') || '';
  const rawQueryMode = searchParams?.get('mode');
  const queryMode: 'create' | 'join' | undefined =
    rawQueryMode === 'create' || rawQueryMode === 'join' ? rawQueryMode : undefined;
  const rawQueryInstitutionType = searchParams?.get('institution_type');
  const queryInstitutionType: 'SCHOOL' | 'COACHING_CENTER' | undefined =
    rawQueryInstitutionType === 'SCHOOL' || rawQueryInstitutionType === 'COACHING_CENTER'
      ? rawQueryInstitutionType
      : undefined;
  const rawQueryRole = searchParams?.get('role');
  const queryRole: Role | undefined =
    rawQueryRole &&
    ['TEACHER', 'AUTHORIZED_STAFF', 'STUDENT', 'HEAD_TEACHER', 'COACHING_DIRECTOR'].includes(
      rawQueryRole,
    )
      ? (rawQueryRole as Role)
      : undefined;

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [institutionOptions, setInstitutionOptions] = React.useState<
    Array<{ value: string; label: string }>
  >([]);
  const [institutionsError, setInstitutionsError] = React.useState<string | null>(null);
  const [institutionsLoaded, setInstitutionsLoaded] = React.useState(false);
  const [draft, setDraft] = React.useState<Partial<RegistrationFormData> | null>(null);
  const [draftLoaded, setDraftLoaded] = React.useState(!verificationToken);

  React.useEffect(() => {
    if (!verificationToken) return;
    try {
      const raw = sessionStorage.getItem('amar_school_registration_draft');
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setDraft(JSON.parse(raw) as Partial<RegistrationFormData>);
    } catch {
      // Ignore unavailable session storage.
    }
    setDraftLoaded(true);
  }, [verificationToken]);

  React.useEffect(() => {
    let isMounted = true;

    async function loadInstitutions() {
      try {
        const records = await apiClient.get<InstitutionRecord[]>('/institutions/public/', {
          skipAuthRefresh: true,
        });
        if (!isMounted) return;
        const active = (records || []).filter(
          (record) =>
            !('status' in record) || (record as { status?: string }).status !== 'SUSPENDED',
        );
        const options = active.map((record) => ({
          value: String(record.id),
          label: `${record.name}${record.code ? ` (${record.code})` : ''}`,
        }));
        setInstitutionOptions(options);
        if (options.length === 0) {
          setInstitutionsError(
            isBn
              ? 'এখনো কোনো প্রতিষ্ঠান নেই। প্রথম প্রতিষ্ঠানটি আপনি তৈরি করতে পারেন।'
              : 'No institutions exist yet. You can create the first one.',
          );
        }
      } catch {
        if (isMounted) {
          setInstitutionsError(
            isBn
              ? 'প্রতিষ্ঠানের তালিকা লোড করা যায়নি। ব্যাকএন্ড চলছে কি না যাচাই করুন।'
              : 'Could not load institutions. Check that the backend is running.',
          );
        }
      } finally {
        if (isMounted) setInstitutionsLoaded(true);
      }
    }

    void loadInstitutions();
    return () => {
      isMounted = false;
    };
  }, [isBn]);

  const handleRegister = async (data: RegistrationFormData) => {
    setIsLoading(true);
    setErrorMessage(null);

    const isCreate = data.mode === 'create';
    const instId =
      !isCreate && data.institutionId ? parseInt(data.institutionId, 10) || undefined : undefined;
    const name = data.fullNameBn || data.fullNameEn || 'ব্যবহারকারী';
    const selectedInstitutionName = isCreate
      ? data.institutionName.trim()
      : institutionOptions.find((option) => option.value === data.institutionId)?.label ||
        queryInstitutionName ||
        '';

    try {
      if (!verificationToken) {
        // Step 1: verify the phone number with an SMS OTP before registration.
        try {
          sessionStorage.setItem(
            'amar_school_registration_draft',
            JSON.stringify({
              fullNameBn: data.fullNameBn,
              fullNameEn: data.fullNameEn,
              role: data.role || 'TEACHER',
              mode: data.mode,
              institutionId: data.institutionId,
              institutionName: data.institutionName,
              institutionType: data.institutionType,
            }),
          );
        } catch {
          // Ignore unavailable session storage.
        }
        const otpResponse = await authService.requestOtp({
          phone_number: data.phone,
          purpose: 'REGISTRATION',
          institution_id: instId,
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
        if (instId) params.set('institution_id', String(instId));
        if (selectedInstitutionName) params.set('institution_name', selectedInstitutionName);
        params.set('mode', data.mode);
        params.set('institution_type', data.institutionType);
        params.set('role', data.role || 'TEACHER');
        if (otpResponse.data?.cooldown_remaining_seconds !== undefined) {
          params.set('cooldown', String(otpResponse.data.cooldown_remaining_seconds));
        }
        if (otpResponse.data?.attempts_exhausted) {
          params.set('notice', 'exhausted');
        }
        router.push(`/verify-otp?${params.toString()}`);
        return;
      }

      // Step 2: OTP verified — create the institution or send a join request.
      const registration = await authService.register({
        phone_number: data.phone,
        pin: data.pin,
        name,
        role: data.role || 'TEACHER',
        mode: data.mode,
        institution_id: instId,
        institution_name: isCreate ? data.institutionName.trim() : undefined,
        institution_type: isCreate ? data.institutionType : undefined,
        verification_token: verificationToken,
      });

      try {
        sessionStorage.removeItem('amar_school_registration_draft');
      } catch {
        // Ignore unavailable session storage.
      }

      if (isCreate) {
        // The creator is already active; send them straight to sign in.
        router.push(
          `/login?registered=1&phone=${encodeURIComponent(data.phone)}&institution=${encodeURIComponent(
            selectedInstitutionName,
          )}`,
        );
        return;
      }

      const pendingParams = new URLSearchParams({
        phone: data.phone,
      });
      const registeredInstitutionId = registration.membership?.institution;
      if (registeredInstitutionId) {
        pendingParams.set('institution', String(registeredInstitutionId));
      } else if (data.institutionId) {
        pendingParams.set('institution', data.institutionId);
      }
      if (selectedInstitutionName) pendingParams.set('institution_name', selectedInstitutionName);
      router.push(`/registration-pending?${pendingParams.toString()}`);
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

  if (!draftLoaded || !institutionsLoaded) {
    return (
      <div className="space-y-4">
        <div className="mb-6 space-y-1 text-center">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
            {dict.auth.registerTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{dict.auth.registerSubtitle}</p>
        </div>
        {institutionsError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {institutionsError}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {isBn ? 'প্রতিষ্ঠানের তালিকা লোড হচ্ছে…' : 'Loading institutions…'}
          </div>
        )}
        <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
          >
            {dict.auth.loginNow}
          </button>
        </div>
      </div>
    );
  }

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
          ? (draft?.mode || queryMode) === 'create'
            ? isBn
              ? 'ধাপ ২/২: মোবাইল নম্বর যাচাই সম্পন্ন। পিন দিয়ে নিবন্ধন শেষ করলেই আপনার প্রতিষ্ঠান ও প্রধান শিক্ষক/পরিচালক অ্যাকাউন্ট সক্রিয় হবে।'
              : 'Step 2 of 2: phone verified. Set your PIN and your institution and Head Teacher/Director account will be active immediately.'
            : isBn
              ? 'ধাপ ২/২: মোবাইল নম্বর যাচাই সম্পন্ন। পিন দিয়ে অনুরোধ পাঠান; প্রতিষ্ঠানের প্রধান অনুমোদন করলে সব ফিচার চালু হবে।'
              : 'Step 2 of 2: phone verified. Set your PIN and send the join request; the institution head must approve it before full access.'
          : isBn
            ? 'ধাপ ১/২: তথ্য পূরণ করে “OTP পাঠান” চাপুন। SMS কোড যাচাইয়ের পর নিবন্ধন সম্পন্ন হবে।'
            : 'Step 1 of 2: fill in your details and press “Send OTP”. Registration completes after the SMS code is verified.'}
      </div>

      <RegistrationForm
        onSubmit={handleRegister}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onClearError={() => setErrorMessage(null)}
        institutionOptions={institutionOptions}
        initialValues={{
          ...(draft ?? {}),
          phone: verifiedPhone,
          mode: draft?.mode || queryMode,
          role: queryRole || draft?.role || 'TEACHER',
          institutionName: draft?.institutionName || queryInstitutionName || '',
          institutionType: draft?.institutionType || queryInstitutionType,
          institutionId: queryInstitutionId || draft?.institutionId || institutionOptions[0]?.value,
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
