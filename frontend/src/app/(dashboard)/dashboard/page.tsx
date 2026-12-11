'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { RouteShell } from '@/components/layout/route-shell';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';

export default function DashboardPage() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const { isPlatformAdmin, activeMembership, isLoading } = useSession();
  const isBn = locale === 'bn';

  React.useEffect(() => {
    if (!isLoading && isPlatformAdmin && !activeMembership) {
      router.replace('/platform');
    }
  }, [isLoading, isPlatformAdmin, activeMembership, router]);

  if (!isLoading && isPlatformAdmin && !activeMembership) {
    return null;
  }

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
