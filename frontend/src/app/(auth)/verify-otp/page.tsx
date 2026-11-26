'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { OTPVerification } from '@/components/auth/otp-verification';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { isApiError } from '@/lib/api/errors';

function VerifyOTPContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBn = locale === 'bn';

  const phone = searchParams?.get('phone') || '01711000001';
  const purpose =
    (searchParams?.get('purpose') as 'LOGIN' | 'REGISTRATION' | 'RESET_PIN' | 'PIN_RESET') ||
    'LOGIN';
  const challengeId = searchParams?.get('challenge_id') || undefined;
  const institutionId = searchParams?.get('institution_id') || '';
  const institutionName = searchParams?.get('institution_name') || '';
  const institutionType = searchParams?.get('institution_type') || '';
  const mode = searchParams?.get('mode') || '';
  const role = searchParams?.get('role') || '';

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [devOtp, setDevOtp] = React.useState<string | null>(null);

  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem('amar_school_dev_otp');
      if (!raw) return;
      const parsed = JSON.parse(raw) as { phone?: string; code?: string };
      if (parsed.phone === phone && parsed.code) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDevOtp(parsed.code);
      }
    } catch {
      // Ignore unavailable session storage.
    }
  }, [phone]);

  const handleVerify = async (otp: string) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await authService.verifyOtp({
        phone_number: phone,
        otp_code: otp,
        purpose,
        challenge_id: challengeId,
      });

      try {
        sessionStorage.removeItem('amar_school_dev_otp');
      } catch {
        // Ignore unavailable session storage.
      }

      if (purpose === 'REGISTRATION') {
        const token = res.data?.verification_token || res.verification_token || '';
        const params = new URLSearchParams({
          phone,
          token,
        });
        if (institutionId) params.set('institution_id', institutionId);
        if (institutionName) params.set('institution_name', institutionName);
        if (institutionType) params.set('institution_type', institutionType);
        if (mode) params.set('mode', mode);
        if (role) params.set('role', role);
        router.push(`/register?${params.toString()}`);
      } else if (purpose === 'PIN_RESET' || purpose === 'RESET_PIN') {
        const token = res.data?.verification_token || res.verification_token || '';
        router.push(
          `/reset-pin?phone=${encodeURIComponent(phone)}&token=${encodeURIComponent(token)}`,
        );
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      if (isApiError(err)) {
        setErrorMessage(err.getUserMessage(isBn ? 'bn' : 'en'));
      } else {
        setErrorMessage(isBn ? 'ভুল ওটিপি কোড প্রদান করা হয়েছে।' : 'Invalid OTP code.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    try {
      const response = await authService.requestOtp({
        phone_number: phone,
        purpose,
      });
      if (response.data?.dev_otp_code) {
        setDevOtp(response.data.dev_otp_code);
        try {
          sessionStorage.setItem(
            'amar_school_dev_otp',
            JSON.stringify({ phone, code: response.data.dev_otp_code }),
          );
        } catch {
          // Ignore unavailable session storage.
        }
      }
    } catch (err: unknown) {
      if (isApiError(err)) {
        setErrorMessage(err.getUserMessage(isBn ? 'bn' : 'en'));
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="mb-6 space-y-1 text-center">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {dict.auth.otpTitle}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{dict.auth.otpSubtitle}</p>
      </div>

      {devOtp && (
        <div
          role="status"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200"
        >
          <span className="font-semibold">{isBn ? 'ডেভেলপমেন্ট OTP:' : 'Development OTP:'}</span>{' '}
          <span className="font-mono text-base font-bold tracking-widest">{devOtp}</span>
          <p className="mt-1 text-[11px] text-sky-700 dark:text-sky-300">
            {isBn
              ? 'লোকাল টেস্টের সুবিধার জন্য দেখানো হচ্ছে। প্রোডাকশনে এই কোড দেখা যাবে না।'
              : 'Shown only in local development. This code is never returned in production.'}
          </p>
        </div>
      )}

      <OTPVerification
        phone={phone}
        onVerify={handleVerify}
        onResendOtp={handleResendOtp}
        onEditPhone={() => router.push('/login')}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onClearError={() => setErrorMessage(null)}
      />
    </div>
  );
}

export default function VerifyOTPPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-center text-xs text-slate-400">Loading...</div>}
    >
      <VerifyOTPContent />
    </React.Suspense>
  );
}
