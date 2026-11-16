'use client';

import React from 'react';
import { useSession } from '@/lib/session';
import { useI18n } from '@/lib/i18n/context';
import { HeadTeacherView } from './views/head-teacher-view';
import { CoachingDirectorView } from './views/coaching-director-view';
import { AssistantHeadTeacherView } from './views/assistant-head-teacher-view';
import { TeacherView } from './views/teacher-view';
import { AuthorizedStaffView } from './views/authorized-staff-view';
import { StudentView } from './views/student-view';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/feedback/empty-state';
import { RetryPanel } from '@/components/feedback/retry-panel';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';

export type DashboardStatus = 'normal' | 'loading' | 'empty' | 'error';

export interface DashboardViewProps {
  forcedRole?: UserRole;
  forcedInstitutionType?: InstitutionType;
  status?: DashboardStatus;
  onRetry?: () => void;
  headingLevel?: 'h2' | 'h3' | 'h4';
  className?: string;
}

export function DashboardView({
  forcedRole,
  forcedInstitutionType,
  status = 'normal',
  onRetry,
  headingLevel = 'h3',
  className,
}: DashboardViewProps) {
  const { currentRole, institutionType } = useSession();
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const activeRole = forcedRole ?? currentRole;
  const activeInstType = forcedInstitutionType ?? institutionType;

  // 1. Loading Skeleton State
  if (status === 'loading') {
    return (
      <div className={className} aria-busy="true" aria-label={dict.dashboard.loadingDashboard}>
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} className="p-5 shadow-xs">
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <div className="h-4 w-28 animate-pulse rounded-md bg-slate-200 dark:bg-slate-700" />
                    <div className="h-8 w-20 animate-pulse rounded-md bg-slate-300 dark:bg-slate-600" />
                  </div>
                  <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
                </div>
                <div className="mt-4 h-3 w-36 animate-pulse rounded-md bg-slate-200 dark:bg-slate-700" />
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card className="h-64 animate-pulse bg-slate-100/60 dark:bg-slate-800/40" />
              <Card className="h-56 animate-pulse bg-slate-100/60 dark:bg-slate-800/40" />
            </div>
            <div className="space-y-6">
              <Card className="h-48 animate-pulse bg-slate-100/60 dark:bg-slate-800/40" />
              <Card className="h-64 animate-pulse bg-slate-100/60 dark:bg-slate-800/40" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Error State with Retry
  if (status === 'error') {
    return (
      <div className={className}>
        <RetryPanel
          title={dict.dashboard.errorDashboardTitle}
          description={dict.dashboard.errorDashboardDesc}
          retryLabel={dict.dashboard.retry}
          onRetry={onRetry ?? (() => {})}
        />
      </div>
    );
  }

  // 3. Empty State
  if (status === 'empty') {
    return (
      <div className={className}>
        <EmptyState
          title={dict.dashboard.emptyDashboardTitle}
          description={dict.dashboard.emptyDashboardDesc}
          actionLabel={dict.dashboard.retry}
          onAction={onRetry}
        />
      </div>
    );
  }

  // 4. Role-Specific Populated Dashboard
  return (
    <div className={className}>
      {(() => {
        switch (activeRole) {
          case 'COACHING_DIRECTOR':
            return <CoachingDirectorView headingLevel={headingLevel} />;
          case 'ASSISTANT_HEAD_TEACHER':
            return <AssistantHeadTeacherView headingLevel={headingLevel} />;
          case 'TEACHER':
            return <TeacherView headingLevel={headingLevel} />;
          case 'AUTHORIZED_STAFF':
            return <AuthorizedStaffView headingLevel={headingLevel} />;
          case 'STUDENT':
            return <StudentView headingLevel={headingLevel} />;
          case 'HEAD_TEACHER':
          default:
            return <HeadTeacherView headingLevel={headingLevel} />;
        }
      })()}
    </div>
  );
}
