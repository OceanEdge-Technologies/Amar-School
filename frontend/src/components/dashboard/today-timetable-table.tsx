'use client';

import React, { useEffect, useState } from 'react';
import { ScheduleTable } from './schedule-table';
import { timetableService } from '@/lib/api/timetable-service';
import { TimetableAssignmentRecord } from '@/lib/api/types';
import { SchedulePeriodItem } from '@/types/dashboard';

interface TodayTimetableTableProps {
  title?: string;
  description?: string;
  headingLevel?: 'h2' | 'h3' | 'h4';
  className?: string;
}

function isoWeekday(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function toTime(value: string): string {
  return value.slice(0, 5);
}

function statusFor(item: TimetableAssignmentRecord, now: Date): SchedulePeriodItem['status'] {
  const today = now.toISOString().slice(0, 10);
  const start = new Date(`${today}T${item.start_time}`);
  const end = new Date(`${today}T${item.end_time}`);
  if (now > end) return 'COMPLETED';
  if (now >= start && now <= end) return 'IN_PROGRESS';
  return 'UPCOMING';
}

export function TodayTimetableTable({
  title,
  description,
  headingLevel,
  className,
}: TodayTimetableTableProps) {
  const [assignments, setAssignments] = useState<TimetableAssignmentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const response = await timetableService.getAssignments({
          weekday: isoWeekday(new Date()),
          limit: 50,
        });
        if (!ignore) setAssignments(response.results);
      } catch {
        if (!ignore) setAssignments([]);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  if (isLoading) {
    return (
      <ScheduleTable
        periods={[]}
        title={title}
        description={description}
        headingLevel={headingLevel}
        className={className}
      />
    );
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const periods: SchedulePeriodItem[] = assignments.map((assignment) => ({
    id: assignment.id,
    periodBn: assignment.period_name,
    periodEn: assignment.period_name,
    time: `${toTime(assignment.start_time)} - ${toTime(assignment.end_time)}`,
    subjectBn: assignment.subject_name,
    subjectEn: assignment.subject_name,
    targetBn: `${assignment.class_name} • ${assignment.teacher_name}`,
    targetEn: `${assignment.class_name} • ${assignment.teacher_name}`,
    room: '',
    status: statusFor(assignment, now),
    attendanceHref: `/attendance?class_id=${encodeURIComponent(assignment.class_id)}&period_id=${encodeURIComponent(assignment.period)}&date=${today}`,
  }));

  return (
    <ScheduleTable
      periods={periods}
      title={title}
      description={description}
      headingLevel={headingLevel}
      className={className}
    />
  );
}
