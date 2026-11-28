'use client';

import React from 'react';
import { useLiveDashboardData, withLiveValue } from '@/lib/hooks/use-live-dashboard';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard } from '../metric-card';
import { PendingApprovals } from '../pending-approvals';
import { QuickActions } from '../quick-actions';
import { MembershipApprovals } from '../membership-approvals';
import { ActivityFeed } from '../activity-feed';
import {
  AUTHORIZED_STAFF_METRICS,
  AUTHORIZED_STAFF_PENDING_REGISTRATIONS,
  AUTHORIZED_STAFF_QUICK_ACTIONS,
} from '@/fixtures/sample-dashboard';
import { useI18n } from '@/lib/i18n/context';
import { FileCheck, ArrowRight, ShieldCheck } from 'lucide-react';

export interface AuthorizedStaffViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function AuthorizedStaffView({ headingLevel = 'h3' }: AuthorizedStaffViewProps) {
  const live = useLiveDashboardData();
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const HeadingTag = headingLevel;

  return (
    <div className="space-y-6">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {AUTHORIZED_STAFF_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={withLiveValue(metric, live)} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Live registration/membership approvals for authorized staff (DEC-07) */}
          <MembershipApprovals />
          {/* Pending Student Registrations Verification */}
          <PendingApprovals
            initialItems={[]}
            title={isBn ? 'শিক্ষার্থী ও প্রোফাইল যাচাইকরণ' : 'Student & Profile Verifications'}
            description={
              isBn
                ? 'নতুন ভর্তি ও নথি সংশোধনের জন্য অপেক্ষমাণ আবেদনপত্র'
                : 'Applications awaiting clerical check and profile update'
            }
            headingLevel={headingLevel}
          />

          {/* D04 Staff Capability Notice Card */}
          <Card className="border-sky-200 bg-sky-50/40 dark:border-sky-900/40 dark:bg-sky-950/20">
            <CardHeader className="pb-3">
              <HeadingTag className="flex items-center gap-2 text-base font-bold text-sky-900 dark:text-sky-300">
                <ShieldCheck
                  className="h-5 w-5 text-sky-600 dark:text-sky-400"
                  aria-hidden="true"
                />
                <span>
                  {isBn ? 'অনুমোদিত স্টাফ দায়িত্ব পরিধি (D04)' : 'Authorized Staff Scope (D04)'}
                </span>
              </HeadingTag>
              <CardDescription className="text-xs text-sky-800 dark:text-sky-400">
                {isBn
                  ? 'স্টাফ হিসেবে আপনি শিক্ষার্থী তালিকা, দৈনিক উপস্থিতি শিট এবং সংরক্ষিত নথিপত্র আপলোড করার অনুমতিপ্রাপ্ত। নীতিগত বা প্রতিষ্ঠান সেটিংস পরিবর্তন প্রধান শিক্ষকের এখতিয়ারাধীন।'
                  : 'Authorized to view student rosters, attendance logs, and upload restricted certificates. Institutional policy and settings remain exclusive to the Head Teacher.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                <Link href="/documents">
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-sky-300 bg-white dark:bg-slate-900"
                  >
                    <FileCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isBn ? 'নথিপত্র আপলোড সেন্টারে যান' : 'Go to Document Archive'}</span>
                  </Button>
                </Link>
                <Link href="/students">
                  <Button variant="ghost" size="sm" className="text-sky-800 dark:text-sky-300">
                    <span>{isBn ? 'শিক্ষার্থী ডিরেক্টরি' : 'Student Directory'}</span>
                    <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Quick Actions */}
          <QuickActions actions={AUTHORIZED_STAFF_QUICK_ACTIONS} headingLevel={headingLevel} />

          {/* Activity Feed */}
          <ActivityFeed activities={[]} headingLevel={headingLevel} />
        </div>
      </div>
    </div>
  );
}
