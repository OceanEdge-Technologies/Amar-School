'use client';

/**
 * Live dashboard data (production cleanup).
 *
 * Replaces the fixture-driven dashboard numbers with values fetched from the
 * reporting, student and teacher APIs. Anything that cannot be measured yet
 * renders as an em dash instead of an invented figure.
 */

import { useEffect, useState } from 'react';
import { reportService } from '@/lib/api/report-service';
import { studentService } from '@/lib/api/student-service';
import { teacherService } from '@/lib/api/teacher-service';
import { timetableService } from '@/lib/api/timetable-service';
import type { AttendanceBreakdownItem, DashboardMetric } from '@/types/dashboard';

export interface LiveDashboardData {
  loading: boolean;
  students: number | null;
  teachers: number | null;
  attendancePercent: number | null;
  present: number | null;
  absent: number | null;
  approvedLeave: number | null;
  publishedMarks: number | null;
  assignedClasses: number | null;
  todayClasses: number | null;
  breakdown: AttendanceBreakdownItem[];
}

const EMPTY: LiveDashboardData = {
  loading: true,
  students: null,
  teachers: null,
  attendancePercent: null,
  present: null,
  absent: null,
  approvedLeave: null,
  publishedMarks: null,
  assignedClasses: null,
  todayClasses: null,
  breakdown: [],
};

export function useLiveDashboardData(): LiveDashboardData {
  const [data, setData] = useState<LiveDashboardData>(EMPTY);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [summary, students, teachers, timetable] = await Promise.allSettled([
        reportService.getSummary(),
        studentService.getStudents({ page_size: 1 }),
        teacherService.getTeachers({ page_size: 1 }),
        timetableService.getAssignments({ limit: 100 }),
      ]);

      if (cancelled) return;

      const s = summary.status === 'fulfilled' ? summary.value : null;
      const rows = s?.monthly_attendance ?? [];
      const breakdown: AttendanceBreakdownItem[] = rows.map((row) => ({
        id: row.label,
        nameBn: row.label,
        nameEn: row.label,
        total: row.recorded_periods,
        present: row.present,
        absent: row.absent,
        leave: row.approved_leave,
        rate: row.recorded_periods
          ? Math.round((row.present / row.recorded_periods) * 1000) / 10
          : 0,
      }));

      setData({
        loading: false,
        students: students.status === 'fulfilled' ? students.value.count : null,
        teachers: teachers.status === 'fulfilled' ? teachers.value.count : null,
        attendancePercent: s ? s.attendance.attendance_percentage : null,
        present: s ? s.attendance.present : null,
        absent: s ? s.attendance.absent : null,
        approvedLeave: s ? s.attendance.approved_leave : null,
        publishedMarks: s ? s.results.published_marks_entries : null,
        assignedClasses:
          timetable.status === 'fulfilled'
            ? new Set(timetable.value.results.map((item) => item.class_id)).size
            : null,
        todayClasses:
          timetable.status === 'fulfilled'
            ? timetable.value.results.filter(
                (item) => item.weekday === (new Date().getDay() + 6) % 7,
              ).length
            : null,
        breakdown,
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return data;
}

/** Replace a fixture metric's value with a measured one; strip invented trends/copy. */
export function withLiveValue(metric: DashboardMetric, data: LiveDashboardData): DashboardMetric {
  let value: number | string = '—';

  switch (metric.iconKey) {
    case 'student':
      value = data.students ?? '—';
      break;
    case 'teacher':
      value = data.teachers ?? '—';
      break;
    case 'class':
      value = data.assignedClasses ?? '—';
      break;
    case 'clock':
      value = data.todayClasses ?? '—';
      break;
    case 'attendance':
      value = data.attendancePercent === null ? '—' : `${data.attendancePercent}%`;
      break;
    case 'leave':
      value = data.approvedLeave ?? '—';
      break;
    case 'exam':
      value = data.publishedMarks ?? '—';
      break;
    default:
      value = '—';
  }

  return {
    ...metric,
    value,
    trend: undefined,
    subtextBn: undefined,
    subtextEn: undefined,
  };
}
