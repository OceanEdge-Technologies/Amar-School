'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { DocumentsWorkflow } from '@/components/features/documents-workflow';

export default function DocumentsPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.documentsTitle}
      description={dict.routeShells.documentsDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.documents },
      ]}
      actions={null}
    >
      <DocumentsWorkflow />
    </RouteShell>
  );
}
