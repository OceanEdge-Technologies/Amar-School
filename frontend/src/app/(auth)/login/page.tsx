'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { useI18n } from '@/lib/i18n/context';
import { useSession, getPostLoginRedirect } from '@/lib/session/session-context';
import { getApiErrorMessage, isApiError } from '@/lib/api/errors';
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
  const isRegistered = searchParams?.get('registered') === '1';
  const registeredInstitution = searchParams?.get('institution') || '';
  const expiredNotice = isExpired
    ? isBn
      ? 'আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
      : 'Your session has expired. Please log in again.'
    : null;
  const registeredNotice = isRegistered
    ? isBn
      ? `${registeredInstitution ? `${registeredInstitution} ` : ''}তৈরি হয়েছে। এখন আপনার পিন দিয়ে লগইন করুন।`
      : `${registeredInstitution ? `${registeredInstitution} ` : ''}is ready. Sign in with your PIN to open the dashboard.`
    : null;

  // Registration success and expired-session hints are informational, not errors.
  const noticeMessage = errorMessage ? null : (registeredNotice ?? expiredNotice);

  const handleLoginSubmit = async (data: { phone: string; pin: string }) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await login(data.phone, data.pin);
      const isPlatformOwner = Boolean(res.user.is_staff || res.user.is_superuser);
      const redirectParam = searchParams?.get('redirect');
      const activeMemberships = (res.memberships || []).filter(
        (membership) => membership.status === 'ACTIVE',
      );
      const hasActiveMembership = activeMemberships.length > 0;
      if (isPlatformOwner && (!hasActiveMembership || redirectParam?.startsWith('/platform'))) {
        router.push(redirectParam || '/platform');
        return;
      }
      if (
        res.user.status === 'PENDING' ||
        res.user.status === 'PENDING_APPROVAL' ||
        (!hasActiveMembership && (res.pending_memberships || []).length > 0)
      ) {
        router.push(`/registration-pending?phone=${encodeURIComponent(data.phone)}`);
        return;
      }

      if (!hasActiveMembership) {
        router.push('/onboarding');
        return;
      }

      const primaryMembership =
        res.active_membership ||
        activeMemberships.find((membership) => membership.is_primary) ||
        activeMemberships[0];

      if (
        primaryMembership?.payment_required ||
        primaryMembership?.institution_status === 'PENDING'
      ) {
        router.push('/onboarding/payment');
        return;
      }

      const primaryRole = (primaryMembership?.role as UserRole) || 'HEAD_TEACHER';
      const targetUrl = redirectParam || getPostLoginRedirect(primaryRole);
      router.push(targetUrl);
    } catch (err: unknown) {
      if (isApiError(err)) {
        setErrorMessage(
          getApiErrorMessage(
            err,
            isBn ? 'bn' : 'en',
            isBn ? 'মোবাইল নম্বর অথবা পিন সঠিক নয়।' : 'Invalid mobile number or PIN.',
          ),
        );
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
        defaultPhone={searchParams?.get('phone') || ''}
        isLoading={isLoading}
        errorMessage={errorMessage}
        noticeMessage={noticeMessage}
        noticeTone={isRegistered ? 'success' : 'warning'}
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
