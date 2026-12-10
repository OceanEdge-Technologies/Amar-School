import type { TimetableAssignmentRecord } from '@/lib/api/types';

export interface NextClassMatch {
  assignment: TimetableAssignmentRecord;
  isLive: boolean;
  isToday: boolean;
  minutesUntilStart: number;
  minutesRemaining: number;
}

export interface TodayRoutineStats {
  todayTotal: number;
  todayCompleted: number;
  todayLiveCount: number;
  nextMatch: NextClassMatch | null;
}

export const WEEKDAY_NAMES: Array<{ value: number; bn: string; en: string }> = [
  { value: 6, bn: 'রবিবার', en: 'Sunday' },
  { value: 0, bn: 'সোমবার', en: 'Monday' },
  { value: 1, bn: 'মঙ্গলবার', en: 'Tuesday' },
  { value: 2, bn: 'বুধবার', en: 'Wednesday' },
  { value: 3, bn: 'বৃহস্পতিবার', en: 'Thursday' },
  { value: 4, bn: 'শুক্রবার', en: 'Friday' },
  { value: 5, bn: 'শনিবার', en: 'Saturday' },
];

export function toIsoWeekday(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function formatShortTime(value: string): string {
  return value ? value.slice(0, 5) : '';
}

function minutesSinceMidnight(timeStr: string): number {
  const parts = timeStr.split(':');
  const h = Number(parts[0] || 0);
  const m = Number(parts[1] || 0);
  return h * 60 + m;
}

export function formatDurationLabel(totalMinutes: number, isBn: boolean): string {
  const safe = Math.max(1, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours > 0 && mins > 0) {
    return isBn ? `${hours} ঘণ্টা ${mins} মিনিট` : `${hours}h ${mins}m`;
  }
  if (hours > 0) {
    return isBn ? `${hours} ঘণ্টা` : `${hours}h`;
  }
  return isBn ? `${mins} মিনিট` : `${mins}m`;
}

export function weekdayLabel(weekday: number, isBn: boolean): string {
  const found = WEEKDAY_NAMES.find((item) => item.value === weekday);
  if (!found) return '';
  return isBn ? found.bn : found.en;
}

/**
 * Compute live, upcoming, and completed schedule summary from weekly timetable rows.
 */
export function summarizeSchedule(
  assignments: TimetableAssignmentRecord[],
  now: Date,
): TodayRoutineStats {
  const todayIso = toIsoWeekday(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const todayRows = assignments
    .filter((item) => item.weekday === todayIso)
    .slice()
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  let todayCompleted = 0;
  let todayLiveCount = 0;
  let liveCandidate: NextClassMatch | null = null;
  let nextTodayCandidate: NextClassMatch | null = null;

  for (const row of todayRows) {
    const startMin = minutesSinceMidnight(row.start_time);
    const endMin = minutesSinceMidnight(row.end_time);

    if (nowMinutes > endMin) {
      todayCompleted += 1;
    } else if (nowMinutes >= startMin && nowMinutes <= endMin) {
      todayLiveCount += 1;
      if (!liveCandidate) {
        liveCandidate = {
          assignment: row,
          isLive: true,
          isToday: true,
          minutesUntilStart: 0,
          minutesRemaining: Math.max(1, endMin - nowMinutes),
        };
      }
    } else if (startMin > nowMinutes && !nextTodayCandidate) {
      nextTodayCandidate = {
        assignment: row,
        isLive: false,
        isToday: true,
        minutesUntilStart: startMin - nowMinutes,
        minutesRemaining: Math.max(1, endMin - startMin),
      };
    }
  }

  let nextMatch: NextClassMatch | null = liveCandidate ?? nextTodayCandidate;

  // If today's classes finished (or today is empty), look ahead in the next 6 days.
  if (!nextMatch && assignments.length > 0) {
    for (let offset = 1; offset <= 7; offset += 1) {
      const targetIso = (todayIso + offset) % 7;
      const dayRows = assignments
        .filter((item) => item.weekday === targetIso)
        .slice()
        .sort((a, b) => a.start_time.localeCompare(b.start_time));
      if (dayRows.length > 0) {
        const first = dayRows[0];
        nextMatch = {
          assignment: first,
          isLive: false,
          isToday: false,
          minutesUntilStart: offset * 24 * 60 + minutesSinceMidnight(first.start_time) - nowMinutes,
          minutesRemaining: 0,
        };
        break;
      }
    }
  }

  return {
    todayTotal: todayRows.length,
    todayCompleted,
    todayLiveCount,
    nextMatch,
  };
}
