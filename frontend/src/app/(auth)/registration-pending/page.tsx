'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RegistrationPending } from '@/components/auth/registration-pending';

function RegistrationPendingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const phone = searchParams?.get('phone') || '01711000001';
  const institution = searchParams?.get('institution');
  const institutionNameFromQuery = searchParams?.get('institution_name');

  const institutionName =
    institutionNameFromQuery ||
    (institution === 'inst-003'
      ? 'উচ্চতর গণিত ও বিজ্ঞান কোচিং'
      : institution === 'inst-002'
        ? 'অগ্রণী একাডেমি'
        : 'আদর্শ উচ্চ বিদ্যালয়');

  return (
    <RegistrationPending
      phone={phone}
      institutionName={institutionName}
      onBackToLogin={() => router.push('/login')}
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
