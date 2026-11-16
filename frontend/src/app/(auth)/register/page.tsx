'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RegistrationForm, RegistrationFormData } from '@/components/auth/registration-form';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { isApiError } from '@/lib/api/errors';

function RegisterContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBn = locale === 'bn';

  const verificationToken = searchParams?.get('token') || undefined;

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleRegister = async (data: RegistrationFormData) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const instId = data.institutionId ? parseInt(data.institutionId, 10) || undefined : undefined;
      const name = data.fullNameBn || data.fullNameEn || 'ব্যবহারকারী';
      await authService.register({
        phone_number: data.phone,
        pin: data.pin,
        name,
        role: data.role,
        institution_id: instId,
        verification_token: verificationToken,
      });

      // Navigate to registration pending approval
      router.push(
        `/registration-pending?phone=${encodeURIComponent(data.phone)}&institution=${encodeURIComponent(data.institutionId || '')}`,
      );
    } catch (err: unknown) {
      if (isApiError(err)) {
        setErrorMessage(err.getUserMessage(isBn ? 'bn' : 'en'));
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

      <RegistrationForm
        onSubmit={handleRegister}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onClearError={() => setErrorMessage(null)}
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
