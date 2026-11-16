'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { useI18n } from '@/lib/i18n/context';

export default function DashboardPage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.routeShells.dashboardTitle}
      description={dict.routeShells.dashboardDesc}
      breadcrumbs={[
        { label: isBn ? 'হোম' : 'Home', href: '/' },
        { label: dict.navigation.dashboard },
      ]}
      headingLevel="h1"
    >
      <DashboardView headingLevel="h2" />
    </RouteShell>
  );
}
