'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { ReportsWorkflow } from '@/components/features/reports-workflow';

export default function ReportsPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.reportsTitle}
      description={dict.routeShells.reportsDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.reports },
      ]}
      actions={null}
    >
      <ReportsWorkflow />
    </RouteShell>
  );
}
