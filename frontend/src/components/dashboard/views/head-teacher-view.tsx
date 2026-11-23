'use client';

import React from 'react';
import { MetricCard } from '../metric-card';
import { AttendanceChart } from '../attendance-chart';
import { MembershipApprovals } from '../membership-approvals';
import { PendingApprovals } from '../pending-approvals';
import { QuickActions } from '../quick-actions';
import { ActivityFeed } from '../activity-feed';
import {
  HEAD_TEACHER_METRICS,
  SCHOOL_ATTENDANCE_BREAKDOWN,
  HEAD_TEACHER_PENDING_APPROVALS,
  HEAD_TEACHER_QUICK_ACTIONS,
  SAMPLE_RECENT_ACTIVITIES,
} from '@/fixtures/sample-dashboard';

export interface HeadTeacherViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function HeadTeacherView({ headingLevel = 'h3' }: HeadTeacherViewProps) {
  return (
    <div className="space-y-6">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {HEAD_TEACHER_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={metric} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Class-by-Class Attendance Overview */}
          <AttendanceChart items={SCHOOL_ATTENDANCE_BREAKDOWN} headingLevel={headingLevel} />

          {/* Live registration/membership approvals (DEC-07) */}
          <MembershipApprovals />

          {/* Pending Leave, Exam & Registration Approvals */}
          <PendingApprovals
            initialItems={HEAD_TEACHER_PENDING_APPROVALS}
            headingLevel={headingLevel}
          />
        </div>

        <div className="space-y-6">
          {/* Quick Actions Shortcuts */}
          <QuickActions actions={HEAD_TEACHER_QUICK_ACTIONS} headingLevel={headingLevel} />

          {/* Institutional Activity Timeline */}
          <ActivityFeed
            activities={SAMPLE_RECENT_ACTIVITIES.HEAD_TEACHER}
            headingLevel={headingLevel}
          />
        </div>
      </div>
    </div>
  );
}
