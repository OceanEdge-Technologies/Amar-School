'use client';

import React from 'react';
import { UnauthorizedState } from '@/components/feedback/unauthorized-state';
import { useSession } from '@/lib/session/session-context';

export default function UnauthorizedPage() {
  const { currentRole, institutionType, switchRole } = useSession();

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <UnauthorizedState
        currentRole={currentRole}
        institutionType={institutionType}
        onSwitchRole={switchRole}
      />
    </div>
  );
}
