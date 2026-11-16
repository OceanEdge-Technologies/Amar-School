'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { OTPVerification } from '@/components/auth/otp-verification';
import { useI18n } from '@/lib/i18n/context';

function VerifyOTPContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBn = locale === 'bn';

  const phone = searchParams?.get('phone') || '01711000001';
  const purpose = searchParams?.get('purpose') || 'LOGIN';

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleVerify = async (otp: string) => {
    setIsLoading(true);
    setErrorMessage(null);

    // M6 UI fixture validation: Test OTP is 123456
    await new Promise((r) => setTimeout(r, 600));
    setIsLoading(false);

    if (otp !== '123456') {
      setErrorMessage(
        isBn
          ? 'ভুল ওটিপি কোড প্রদান করা হয়েছে (টেস্ট ওটিপি: 123456)'
          : 'Invalid OTP code (Test OTP: 123456)',
      );
      return;
    }

    // Direct to dashboard or root
    router.push('/');
  };

  const handleResendOtp = async () => {
    await new Promise((r) => setTimeout(r, 400));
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
