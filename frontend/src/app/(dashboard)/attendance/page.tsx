'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { AttendanceWorkflow } from '@/components/features/attendance-workflow';

function AttendanceWorkspace() {
  const params = useSearchParams();
  return (
    <AttendanceWorkflow
      initialClassId={params.get('class_id') ?? undefined}
      initialPeriodId={params.get('period_id') ?? undefined}
      initialDate={params.get('date') ?? undefined}
    />
  );
}

export default function AttendancePage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.navigation.attendance}
      description={
        isBn
          ? 'শ্রেণি ও পিরিয়ডভিত্তিক দৈনিক শিক্ষার্থী উপস্থিতি'
          : 'Daily student attendance by class and period'
      }
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.attendance },
      ]}
      actions={null}
    >
      <Suspense
        fallback={
          <div className="py-8 text-center text-sm text-slate-500">
            {isBn ? 'উপস্থিতি লোড হচ্ছে...' : 'Loading attendance...'}
          </div>
        }
      >
        <AttendanceWorkspace />
      </Suspense>
    </RouteShell>
  );
}
