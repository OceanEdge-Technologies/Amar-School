'use client';

import React from 'react';
import { RouteShell } from '@/components/layout/route-shell';
import { useI18n } from '@/lib/i18n/context';
import { TimetableWorkflow } from '@/components/features/timetable-workflow';

export default function TimetablePage() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  return (
    <RouteShell
      title={dict.navigation.timetable}
      description={
        isBn
          ? 'শ্রেণি, বিষয়, শিক্ষক ও পিরিয়ডভিত্তিক সাপ্তাহিক রুটিন'
          : 'Weekly class schedule by class, subject, teacher and period'
      }
      breadcrumbs={[
        { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
        { label: dict.navigation.timetable },
      ]}
      actions={null}
    >
      <TimetableWorkflow />
    </RouteShell>
  );
}
