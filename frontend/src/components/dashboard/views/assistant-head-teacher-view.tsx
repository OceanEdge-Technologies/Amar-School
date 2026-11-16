'use client';

import React from 'react';
import { MetricCard } from '../metric-card';
import { AttendanceChart } from '../attendance-chart';
import { QuickActions } from '../quick-actions';
import { ActivityFeed } from '../activity-feed';
import {
  ASSISTANT_HEAD_TEACHER_METRICS,
  SCHOOL_ATTENDANCE_BREAKDOWN,
  ASSISTANT_HEAD_TEACHER_QUICK_ACTIONS,
  SAMPLE_RECENT_ACTIVITIES,
} from '@/fixtures/sample-dashboard';

export interface AssistantHeadTeacherViewProps {
  headingLevel?: 'h2' | 'h3' | 'h4';
}

export function AssistantHeadTeacherView({ headingLevel = 'h3' }: AssistantHeadTeacherViewProps) {
  return (
    <div className="space-y-6">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ASSISTANT_HEAD_TEACHER_METRICS.map((metric) => (
          <MetricCard key={metric.id} metric={metric} />
        ))}
      </div>

      {/* Main Grid: Left 2/3, Right 1/3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Class-by-Class Attendance Monitor */}
          <AttendanceChart items={SCHOOL_ATTENDANCE_BREAKDOWN} headingLevel={headingLevel} />
        </div>

        <div className="space-y-6">
          {/* Quick Actions */}
          <QuickActions
            actions={ASSISTANT_HEAD_TEACHER_QUICK_ACTIONS}
            headingLevel={headingLevel}
          />

          {/* Academic Activity Timeline */}
          <ActivityFeed
            activities={SAMPLE_RECENT_ACTIVITIES.ASSISTANT_HEAD_TEACHER}
            headingLevel={headingLevel}
          />
        </div>
      </div>
    </div>
  );
}
