/**
 * Amar School Role-Specific Dashboard Contracts & Fixture Types
 * Based on D01-D04, PRD Addendum v1.1, and Release One Scope
 */

export interface DashboardMetric {
  id: string;
  titleBn: string;
  titleEn: string;
  value: number | string;
  unitBn?: string;
  unitEn?: string;
  subtextBn?: string;
  subtextEn?: string;
  trend?: {
    value: number;
    labelBn: string;
    labelEn: string;
    direction: 'up' | 'down' | 'neutral';
  };
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'info';
  iconKey:
    | 'attendance'
    | 'teacher'
    | 'leave'
    | 'exam'
    | 'batch'
    | 'student'
    | 'document'
    | 'activity'
    | 'class'
    | 'clock';
  href?: string;
}

export interface AttendanceBreakdownItem {
  id: string;
  nameBn: string;
  nameEn: string;
  total: number;
  present: number;
  absent: number;
  late?: number;
  leave?: number;
  rate: number;
}

export interface SchedulePeriodItem {
  id: string;
  periodBn: string;
  periodEn: string;
  time: string;
  subjectBn: string;
  subjectEn: string;
  targetBn: string;
  targetEn: string;
  room: string;
  status: 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED';
  attendanceHref?: string;
}

export interface PendingApprovalItem {
  id: string;
  type: 'LEAVE_TEACHER' | 'LEAVE_STUDENT' | 'EXAM_RESULT' | 'REGISTRATION';
  titleBn: string;
  titleEn: string;
  applicantNameBn: string;
  applicantNameEn: string;
  roleLabelBn: string;
  roleLabelEn: string;
  date: string;
  detailsBn: string;
  detailsEn: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface RecentActivityItem {
  id: string;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
  descriptionEn: string;
  timestamp: string;
  category: 'ATTENDANCE' | 'LEAVE' | 'EXAM' | 'DOCUMENT' | 'NOTE' | 'REGISTRATION';
  statusBadge?: {
    labelBn: string;
    labelEn: string;
    variant: 'success' | 'warning' | 'info' | 'default';
  };
}

export interface StudentExamSummaryItem {
  id: string;
  examNameBn: string;
  examNameEn: string;
  subjectBn: string;
  subjectEn: string;
  marksObtained: number;
  totalMarks: number;
  grade: string;
  date: string;
}

export interface ClassNoteItem {
  id: string;
  titleBn: string;
  titleEn: string;
  subjectBn: string;
  subjectEn: string;
  teacherNameBn: string;
  teacherNameEn: string;
  fileType: string;
  fileSize: string;
  uploadedAt: string;
}

export interface BatchSummaryItem {
  id: string;
  nameBn: string;
  nameEn: string;
  subjectBn: string;
  subjectEn: string;
  schedule: string;
  enrolledCount: number;
  maxCapacity: number;
  attendanceTodayPercent: number;
  isActive: boolean;
}

export interface QuickActionItem {
  id: string;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
  descriptionEn: string;
  href: string;
  iconKey:
    | 'attendance'
    | 'leave'
    | 'exam'
    | 'note'
    | 'document'
    | 'class'
    | 'batch'
    | 'student'
    | 'settings'
    | 'report';
  variant?: 'primary' | 'outline' | 'default';
}
