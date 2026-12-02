'use client';

import React from 'react';
import { AuthLayout } from '@/components/auth/auth-layout';
import { OnboardingWizard } from '@/components/auth/onboarding-wizard';
import { useI18n } from '@/lib/i18n/context';

export default function OnboardingPage() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <AuthLayout
      title={isBn ? 'স্বাগতম!' : 'Welcome!'}
      subtitle={
        isBn
          ? 'শুরু করতে আপনার প্রতিষ্ঠান ও প্রথম ক্লাস তৈরি করুন।'
          : 'Set up your institution and first class to get started.'
      }
    >
      <OnboardingWizard />
    </AuthLayout>
  );
}
