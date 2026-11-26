'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { useSession } from '@/lib/session/session-context';
import { RoleRouteGuard } from '@/components/layout/role-route-guard';

export default function DashboardGroupLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentRole, institutionName, institutionType, user, isLoading, sessionStatus } =
    useSession();

  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (isLoading) return;
    if (sessionStatus === 'PENDING_APPROVAL' || sessionStatus === 'NO_MEMBERSHIP') {
      const state = sessionStatus === 'NO_MEMBERSHIP' ? '&state=no-membership' : '';
      router.replace(
        `/registration-pending?phone=${encodeURIComponent(user.phone_number)}${state}`,
      );
      return;
    }
    if (sessionStatus === 'UNAUTHENTICATED' || sessionStatus === 'EXPIRED') {
      router.replace(`/login?redirect=${encodeURIComponent(pathname || '/dashboard')}`);
    }
  }, [isLoading, sessionStatus, router, pathname, user.phone_number]);

  if (!mounted || isLoading || sessionStatus === 'INITIALIZING') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        <span className="animate-pulse">Loading workspace…</span>
      </div>
    );
  }

  if (sessionStatus === 'UNAUTHENTICATED' || sessionStatus === 'EXPIRED') {
    return null;
  }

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
