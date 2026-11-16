'use client';

import React from 'react';
import { useSession } from '@/lib/session/session-context';
import { UnauthorizedState } from '@/components/feedback/unauthorized-state';

export interface RoleRouteGuardProps {
  pathname: string;
  children: React.ReactNode;
}

export function RoleRouteGuard({ pathname, children }: RoleRouteGuardProps) {
  const { currentRole, institutionType, isRouteAllowed, switchRole } = useSession();

  const isAllowed = isRouteAllowed(pathname);

  if (!isAllowed) {
    return (
      <UnauthorizedState
        targetPath={pathname}
        currentRole={currentRole}
        institutionType={institutionType}
        onSwitchRole={switchRole}
      />
    );
  }

  return <>{children}</>;
}
