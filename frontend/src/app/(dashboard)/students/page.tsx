'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { StudentsWorkflow } from '@/components/features/students-workflow';

export default function StudentsPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.studentsTitle}
      description={dict.routeShells.studentsDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.students },
      ]}
      actions={null}
    >
      <StudentsWorkflow />
    </RouteShell>
  );
}
