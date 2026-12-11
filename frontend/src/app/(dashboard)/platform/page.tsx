'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { PlatformAdminWorkflow } from '@/components/features/platform-admin-workflow';
import { useI18n } from '@/lib/i18n/context';

export default function PlatformAdminPage() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={isBn ? 'প্ল্যাটফর্ম অ্যাডমিন ও সাবস্ক্রিপশন' : 'Platform Admin & Subscriptions'}
      description={
        isBn
          ? 'আয়, প্রতিষ্ঠানের মেয়াদ, সাবস্ক্রিপশন নবায়ন, প্ল্যান এবং ব্যবহারকারী ব্যবস্থাপনা'
          : 'Owner control panel for platform income, subscription expiry, renewals, plans, and users.'
      }
      breadcrumbs={[
        { label: isBn ? 'হোম' : 'Home', href: '/' },
        { label: isBn ? 'প্ল্যাটফর্ম অ্যাডমিন' : 'Platform Admin' },
      ]}
      headingLevel="h1"
    >
      <PlatformAdminWorkflow />
    </RouteShell>
  );
}
