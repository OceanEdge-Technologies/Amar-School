'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { SettingsWorkflow } from '@/components/features/settings-workflow';

export default function SettingsPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.settingsTitle}
      description={dict.routeShells.settingsDesc}
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.settings },
      ]}
      actions={null}
    >
      <SettingsWorkflow />
    </RouteShell>
  );
}
