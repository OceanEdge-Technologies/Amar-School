'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { NotesWorkflow } from '@/components/features/notes-workflow';

export default function NotesPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.notesTitle}
      description={dict.routeShells.notesDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.notes },
      ]}
      actions={null}
    >
      <NotesWorkflow />
    </RouteShell>
  );
}
