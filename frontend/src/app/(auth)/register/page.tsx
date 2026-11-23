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
              ? 'কোনো প্রতিষ্ঠান পাওয়া যায়নি। প্রথমে ডেমো ডেটা সিড করুন।'
              : 'No institutions found. Seed the demo data first.',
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

    const instId = data.institutionId ? parseInt(data.institutionId, 10) || undefined : undefined;
    const name = data.fullNameBn || data.fullNameEn || 'ব্যবহারকারী';
    const selectedInstitutionName =
      institutionOptions.find((option) => option.value === data.institutionId)?.label ||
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
              institutionId: data.institutionId,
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
        params.set('role', data.role || 'TEACHER');
        router.push(`/verify-otp?${params.toString()}`);
        return;
      }

      // Step 2: OTP verified — create the pending membership request.
      await authService.register({
        phone_number: data.phone,
        pin: data.pin,
        name,
        role: data.role || 'TEACHER',
        institution_id: instId,
        verification_token: verificationToken,
      });

      const pendingParams = new URLSearchParams({
        phone: data.phone,
        institution: data.institutionId || '',
      });
      if (selectedInstitutionName) pendingParams.set('institution_name', selectedInstitutionName);
      try {
        sessionStorage.removeItem('amar_school_registration_draft');
      } catch {
        // Ignore unavailable session storage.
      }
      router.push(`/registration-pending?${pendingParams.toString()}`);
    } catch (err: unknown) {
      if (isApiError(err)) {
        const fieldMessage = Object.values(err.details || {})
          .flat()
          .filter(Boolean)
          .join(' ');
        setErrorMessage(fieldMessage || err.getUserMessage(isBn ? 'bn' : 'en'));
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

  if (!draftLoaded || institutionOptions.length === 0) {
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
          ? isBn
            ? 'ধাপ ২/২: মোবাইল নম্বর যাচাই সম্পন্ন। এখন বাকি তথ্য দিয়ে নিবন্ধন শেষ করুন। প্রতিষ্ঠান প্রশাসক অনুমোদন করলে লগইন করতে পারবেন।'
            : 'Step 2 of 2: phone verified. Complete your details. You can log in after an institution administrator approves your membership.'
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
          role: queryRole || draft?.role || 'TEACHER',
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
