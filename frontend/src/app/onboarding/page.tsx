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
          ? 'আপনার প্রতিষ্ঠানের লোগো ও তথ্য দিয়ে শুরু করুন এবং জয়েন কোড পান।'
          : 'Set up your school with a logo and basic details to get your join code.'
      }
    >
      <OnboardingWizard />
    </AuthLayout>
  );
}
