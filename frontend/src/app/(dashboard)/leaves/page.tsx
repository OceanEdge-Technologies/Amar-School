'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { LeavesWorkflow } from '@/components/features/leaves-workflow';

export default function LeavesPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.leavesTitle}
      description={dict.routeShells.leavesDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.leave },
      ]}
      actions={null}
    >
      <LeavesWorkflow />
    </RouteShell>
  );
}
