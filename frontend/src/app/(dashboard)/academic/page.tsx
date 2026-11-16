'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { AcademicWorkflow } from '@/components/features/academic-workflow';

export default function AcademicPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.academicTitle}
      description={dict.routeShells.academicDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.academic },
      ]}
      actions={null}
    >
      <AcademicWorkflow />
    </RouteShell>
  );
}
