'use client';

import React from 'react';
import { MetricCard } from '../metric-card';
import { ScheduleTable } from '../schedule-table';
import { PendingApprovals } from '../pending-approvals';
import { QuickActions } from '../quick-actions';
import { ActivityFeed } from '../activity-feed';
import {
  TEACHER_METRICS,
  TEACHER_TODAY_SCHEDULE,
  TEACHER_PENDING_LEAVES,
  TEACHER_QUICK_ACTIONS,
  SAMPLE_RECENT_ACTIVITIES,
} from '@/fixtures/sample-dashboard';

export interface TeacherViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function TeacherView({ headingLevel = 'h3' }: TeacherViewProps) {
  return (
    <div className="space-y-6">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TEACHER_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={metric} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Today's Teaching Schedule */}
          <ScheduleTable periods={TEACHER_TODAY_SCHEDULE} headingLevel={headingLevel} />

          {/* Pending Student Leave Requests (from assigned class) */}
          <PendingApprovals initialItems={TEACHER_PENDING_LEAVES} headingLevel={headingLevel} />
        </div>

        <div className="space-y-6">
          {/* Quick Actions */}
          <QuickActions actions={TEACHER_QUICK_ACTIONS} headingLevel={headingLevel} />

          {/* Teacher Activity Feed */}
          <ActivityFeed activities={SAMPLE_RECENT_ACTIVITIES.TEACHER} headingLevel={headingLevel} />
        </div>
      </div>
    </div>
  );
}
