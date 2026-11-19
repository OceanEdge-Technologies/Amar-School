'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { FeedbackWorkflow } from '@/components/features/feedback-workflow';

export default function FeedbackPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.navigation.feedback}
      description={
        isBn
          ? 'শিক্ষার্থী প্রতিক্রিয়া, মডারেশন এবং শ্রেণিকক্ষ পর্যবেক্ষণ'
          : 'Student feedback, moderation and classroom observations'
      }
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.feedback },
      ]}
      actions={null}
    >
      <FeedbackWorkflow />
    </RouteShell>
  );
}
