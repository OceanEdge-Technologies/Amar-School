'use client';

import React from 'react';
import { OnboardingRegistrationFlow } from '@/components/auth/onboarding-registration-flow';

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-center text-xs text-slate-400">Loading...</div>}
    >
      <OnboardingRegistrationFlow />
    </React.Suspense>
  );
}
