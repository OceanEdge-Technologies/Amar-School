'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { ExamsWorkflow } from '@/components/features/exams-workflow';

export default function ExamsPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.examsTitle}
      description={dict.routeShells.examsDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.exams },
      ]}
      actions={null}
    >
      <ExamsWorkflow />
    </RouteShell>
  );
}
