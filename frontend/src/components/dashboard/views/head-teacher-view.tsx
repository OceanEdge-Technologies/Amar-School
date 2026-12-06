'use client';

import React from 'react';
import { useLiveDashboardData, withLiveValue } from '@/lib/hooks/use-live-dashboard';
import { MetricCard } from '../metric-card';
import { AttendanceChart } from '../attendance-chart';
import { MembershipApprovals } from '../membership-approvals';
import { PendingApprovals } from '../pending-approvals';
import { QuickActions } from '../quick-actions';
import { SchoolJoinCodeCard } from '../school-join-code-card';
import { ActivityFeed } from '../activity-feed';
import { HEAD_TEACHER_METRICS, HEAD_TEACHER_QUICK_ACTIONS } from '@/fixtures/sample-dashboard';

export interface HeadTeacherViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function HeadTeacherView({ headingLevel = 'h3' }: HeadTeacherViewProps) {
  const live = useLiveDashboardData();
  return (
    <div className="space-y-6">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {HEAD_TEACHER_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={withLiveValue(metric, live)} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Class-by-Class Attendance Overview */}
          <AttendanceChart items={live.breakdown} headingLevel={headingLevel} />

          {/* Live registration/membership approvals (DEC-07) */}
          <MembershipApprovals />

          {/* Pending Leave, Exam & Registration Approvals */}
          <PendingApprovals initialItems={[]} headingLevel={headingLevel} />
        </div>

        <div className="space-y-6">
          {/* School Join Code for adding students, teachers & staff */}
          <SchoolJoinCodeCard />

          {/* Quick Actions Shortcuts */}
          <QuickActions actions={HEAD_TEACHER_QUICK_ACTIONS} headingLevel={headingLevel} />

          {/* Institutional Activity Timeline */}
          <ActivityFeed activities={[]} headingLevel={headingLevel} />
        </div>
      </div>
    </div>
  );
}
