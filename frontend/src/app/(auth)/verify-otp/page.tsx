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
    (searchParams?.get('purpose') as 'LOGIN' | 'REGISTRATION' | 'RESET_PIN') || 'LOGIN';
  const challengeId = searchParams?.get('challenge_id') || undefined;

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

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

      if (purpose === 'REGISTRATION') {
        const token = res.data?.verification_token || res.verification_token || '';
        router.push(
          `/register?phone=${encodeURIComponent(phone)}&token=${encodeURIComponent(token)}`,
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
      await authService.requestOtp({
        phone_number: phone,
        purpose,
      });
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
