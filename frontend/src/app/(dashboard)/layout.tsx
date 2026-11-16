'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { useSession } from '@/lib/session/session-context';
import { RoleRouteGuard } from '@/components/layout/role-route-guard';

export default function DashboardGroupLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { currentRole, institutionName, institutionType, user } = useSession();

  return (
    <AppShell
      currentRole={currentRole}
      institutionName={institutionName}
      institutionType={institutionType}
      userName={user.name}
      activeHref={pathname}
    >
      <RoleRouteGuard pathname={pathname}>{children}</RoleRouteGuard>
    </AppShell>
  );
}
