'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { useI18n } from '@/lib/i18n/context';
import { useSession, getPostLoginRedirect } from '@/lib/session/session-context';
import { isApiError } from '@/lib/api/errors';
import { UserRole } from '@/types/roles';

function LoginContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useSession();
  const isBn = locale === 'bn';

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const isExpired = searchParams?.get('expired') === 'true';
  const expiredNotice = isExpired
    ? isBn
      ? 'আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
      : 'Your session has expired. Please log in again.'
    : null;

  const displayError = errorMessage ?? expiredNotice;

  const handleLoginSubmit = async (data: { phone: string; pin: string }) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await login(data.phone, data.pin);
      if (res.user.status === 'PENDING' || res.user.status === 'PENDING_APPROVAL') {
        router.push(`/registration-pending?phone=${encodeURIComponent(data.phone)}`);
        return;
      }
      const primaryRole =
        (res.active_membership?.role as UserRole) ||
        (res.memberships?.[0]?.role as UserRole) ||
        'HEAD_TEACHER';
      const redirectParam = searchParams?.get('redirect');
      const targetUrl = redirectParam || getPostLoginRedirect(primaryRole);
      router.push(targetUrl);
    } catch (err: unknown) {
      if (isApiError(err)) {
        setErrorMessage(err.getUserMessage(isBn ? 'bn' : 'en'));
      } else {
        setErrorMessage(isBn ? 'মোবাইল নম্বর অথবা পিন সঠিক নয়।' : 'Invalid mobile number or PIN.');
      }
    } finally {
      setIsLoading(false);
    }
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
        errorMessage={displayError}
        onClearError={() => setErrorMessage(null)}
      />
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-center text-xs text-slate-400">Loading...</div>}
    >
      <LoginContent />
    </React.Suspense>
  );
}
