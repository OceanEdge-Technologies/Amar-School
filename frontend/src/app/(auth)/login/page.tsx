'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { useI18n } from '@/lib/i18n/context';

export default function LoginPage() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const isBn = locale === 'bn';

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleLoginSubmit = async (data: { phone: string; pin: string }) => {
    setIsLoading(true);
    setErrorMessage(null);

    // M6 UI fixture validation: Test PIN is 123456
    await new Promise((r) => setTimeout(r, 600));
    setIsLoading(false);

    if (data.pin !== '123456') {
      setErrorMessage(
        isBn
          ? 'মোবাইল নম্বর অথবা পিন সঠিক নয় (টেস্ট পিন: 123456)'
          : 'Invalid phone or PIN (Test PIN: 123456)',
      );
      return;
    }

    // Direct to OTP verification
    router.push(`/verify-otp?phone=${encodeURIComponent(data.phone)}`);
  };

  return (
    <div className="space-y-4">
      <div className="mb-6 space-y-1 text-center">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {dict.auth.loginTitle}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{dict.auth.loginSubtitle}</p>
      </div>

      <LoginForm
        onSubmit={handleLoginSubmit}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onClearError={() => setErrorMessage(null)}
      />
    </div>
  );
}
