'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { TeachersWorkflow } from '@/components/features/teachers-workflow';

export default function TeachersPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.teachersTitle}
      description={dict.routeShells.teachersDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.teachers },
      ]}
      actions={null}
    >
      <TeachersWorkflow />
    </RouteShell>
  );
}
