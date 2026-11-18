/**
 * Amar School Release One Feature Contracts & Fixture Types
 * Based on D01-D04, D29, PRD Addendum v1.1, and Release One Scope
 */

import { UserRole } from './roles';

export interface TeacherRecord {
  id: string;
  profileId: string | null;
  membershipId: number;
  nameBn: string;
  nameEn: string;
  phone: string;
  role: UserRole;
  roleTitleBn: string;
  roleTitleEn: string;
  designation: string;
  employeeCode: string;
  subjects: string[];
  status: 'ACTIVE' | 'INACTIVE';
  joinDate: string;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentNameBn: string;
  studentNameEn: string;
  rollNumber: number;
  classId: string;
  classNameBn: string;
  date: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE';
  guardianPhone: string;
  remarks?: string;
}

export interface ExamRecord {
  id: string;
  titleBn: string;
  titleEn: string;
  academicYear: string;
  classGrade: string;
  subjectBn: string;
  subjectEn: string;
  totalMarks: number;
  examDate: string;
  status: 'SCHEDULED' | 'MARKS_PENDING' | 'PENDING_APPROVAL' | 'PUBLISHED';
  approvalRequired: boolean;
  isApproved: boolean;
}

export interface ExamStudentMark {
  studentId: string;
  studentNameBn: string;
  rollNumber: number;
  marksObtained: number;
  grade: string;
  feedback?: string;
}

export interface LeaveApplicationRecord {
  id: string;
  applicantType: 'STUDENT' | 'TEACHER';
  applicantId: string;
  applicantNameBn: string;
  applicantNameEn: string;
  roleLabelBn: string;
  targetClassOrSubject: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reasonBn: string;
  reasonEn: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  appliedAt: string;
  decisionBy?: string;
}

export interface ClassNoteRecord {
  id: string;
  titleBn: string;
  titleEn: string;
  subjectBn: string;
  subjectEn: string;
  classGradeBn: string;
  classGradeEn: string;
  teacherNameBn: string;
  teacherNameEn: string;
  fileType: string;
  fileSize: string;
  uploadedAt: string;
  downloadCount: number;
  uploadedById?: number | null;
  isStoredFile?: boolean;
}

export interface StudentDocumentRecord {
  id: string;
  studentId: string;
  studentNameBn: string;
  studentNameEn: string;
  documentTypeBn: string;
  documentTypeEn: string;
  fileName: string;
  fileSize: string;
  uploadedBy: string;
  uploadedAt: string;
  verificationStatus: 'VERIFIED' | 'PENDING';
  uploadedById?: number | null;
  isStoredFile?: boolean;
}

export interface InstitutionProfile {
  id: string;
  nameBn: string;
  nameEn: string;
  type: 'SCHOOL' | 'COACHING_CENTER';
  eiinOrRegNo: string;
  phone: string;
  email: string;
  addressBn: string;
  addressEn: string;
  activeAcademicYear: string;
  plan: 'BASIC' | 'PREMIUM';
  smsQuota: {
    total: number;
    used: number;
  };
}
