'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { BatchesWorkflow } from '@/components/features/batches-workflow';

export default function BatchesPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.batchesTitle}
      description={dict.routeShells.batchesDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.batches },
      ]}
      actions={null}
    >
      <BatchesWorkflow />
    </RouteShell>
  );
}
