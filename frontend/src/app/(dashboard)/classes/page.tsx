'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { ClassesWorkflow } from '@/components/features/classes-workflow';

export default function ClassesPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.classesTitle}
      description={dict.routeShells.classesDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.classes },
      ]}
      actions={null}
    >
      <ClassesWorkflow />
    </RouteShell>
  );
}
