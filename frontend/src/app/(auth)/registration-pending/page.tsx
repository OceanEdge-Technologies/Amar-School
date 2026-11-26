'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RegistrationPending } from '@/components/auth/registration-pending';
import { useSession } from '@/lib/session/session-context';
import { useI18n } from '@/lib/i18n/context';

function RegistrationPendingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, sessionStatus, refreshSession, logout } = useSession();
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  const queryPhone = searchParams?.get('phone') || '';
  const queryInstitutionName = searchParams?.get('institution_name') || '';
  const isPendingSession = sessionStatus === 'PENDING_APPROVAL';
  const hasNoMembership =
    sessionStatus === 'NO_MEMBERSHIP' || searchParams?.get('state') === 'no-membership';

  const phone = isPendingSession || hasNoMembership ? user.phone_number : queryPhone;
  const institutionName =
    isPendingSession || hasNoMembership ? user.institution_name : queryInstitutionName;

  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [refreshMessage, setRefreshMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (sessionStatus === 'AUTHENTICATED') {
      router.replace('/dashboard');
    }
  }, [sessionStatus, router]);

  const handleRefreshStatus = async () => {
    setIsRefreshing(true);
    setRefreshMessage(null);
    const authenticated = await refreshSession();
    if (authenticated) {
      router.replace('/dashboard');
    } else {
      setRefreshMessage(
        isBn
          ? 'আপনার অনুরোধ এখনো অনুমোদনের অপেক্ষায় আছে।'
          : 'Your request is still awaiting approval.',
      );
      setIsRefreshing(false);
    }
  };

  return (
    <RegistrationPending
      phone={phone}
      institutionName={institutionName}
      onBackToLogin={() => {
        if (isPendingSession || hasNoMembership) {
          void logout();
        } else {
          router.push('/login');
        }
      }}
      onRefreshStatus={isPendingSession ? () => void handleRefreshStatus() : undefined}
      isRefreshing={isRefreshing}
      notice={
        hasNoMembership
          ? isBn
            ? 'আপনার প্রতিষ্ঠানের সদস্যপদ সক্রিয় নয়। প্রতিষ্ঠানের প্রধানকে অনুমোদন বা নতুন অনুরোধ পাঠাতে বলুন।'
            : 'Your institution membership is not active. Ask the institution head to approve or re-send your request.'
          : refreshMessage || undefined
      }
    />
  );
}

export default function RegistrationPendingPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-center text-xs text-slate-400">Loading...</div>}
    >
      <RegistrationPendingContent />
    </React.Suspense>
  );
}
