'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { RegistrationForm, RegistrationFormData } from '@/components/auth/registration-form';
import { useI18n } from '@/lib/i18n/context';

export default function RegisterPage() {
  const { dict } = useI18n();
  const router = useRouter();

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleRegister = async (data: RegistrationFormData) => {
    setIsLoading(true);
    setErrorMessage(null);

    // M6 UI fixture simulation
    await new Promise((r) => setTimeout(r, 600));
    setIsLoading(false);

    // Navigate to registration pending approval
    router.push(
      `/registration-pending?phone=${encodeURIComponent(data.phone)}&institution=${encodeURIComponent(data.institutionId)}`,
    );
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
