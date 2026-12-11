import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { UserRole } from '@/types/roles';
import { academicService } from '@/lib/api/academic-service';
import { teacherService } from '@/lib/api/teacher-service';
import { classSubjectService } from '@/lib/api/class-subject-service';
import { timetableService } from '@/lib/api/timetable-service';
import { attendanceService } from '@/lib/api/attendance-service';
import { subscriptionService } from '@/lib/api/subscription-service';
import {
  StudentsWorkflow,
  TeachersWorkflow,
  ClassesWorkflow,
  SubjectsWorkflow,
  BatchesWorkflow,
  AcademicWorkflow,
  AttendanceWorkflow,
  LeavesWorkflow,
  ExamsWorkflow,
  NotesWorkflow,
  DocumentsWorkflow,
  ReportsWorkflow,
  SettingsWorkflow,
  TimetableWorkflow,
  FeaturesShowcase,
} from '@/components/features';

vi.mock('@/lib/api/report-service', () => ({
  reportService: {
    getSummary: vi.fn().mockResolvedValue({
      filters: {
        academic_year_id: 'year-1',
        academic_year_name: '2026',
        class_id: null,
        from: null,
        to: null,
      },
      attendance: {
        recorded_periods: 10,
        present: 8,
        absent: 1,
        approved_leave: 1,
        attendance_percentage: 80,
      },
      results: {
        average_marks_percentage: 72.5,
        published_marks_entries: 3,
        coverage: [
          {
            exam_id: 'exam-1',
            title: 'অর্ধবার্ষিক গণিত',
            class_name: '১০ম শ্রেণি',
            subject_name: 'গণিত',
            status: 'PUBLISHED',
            exam_date: '2026-06-15',
            total_students: 10,
            entered: 9,
            absent: 1,
            not_entered: 0,
            coverage_percentage: 100,
          },
        ],
      },
      monthly_attendance: [
        {
          year: 2026,
          month: 1,
          label: '2026-01',
          present: 8,
          absent: 1,
          approved_leave: 1,
          recorded_periods: 10,
          attendance_percentage: 80,
        },
      ],
    }),
    getMonthlyAttendance: vi.fn().mockResolvedValue({
      month: '2026-01',
      timezone: 'Asia/Dhaka',
      count: 1,
      results: [
        {
          student_profile_id: 'student-1',
          student_id: 'ST-2026-1001',
          student_user_id: 1,
          student_name: 'আব্দুর রহমান',
          class_name: '১০ম শ্রেণি',
          month: '2026-01',
          recorded_periods: 10,
          present: 8,
          absent: 1,
          approved_leave: 1,
          attendance_percentage: 80,
        },
      ],
    }),
  },
}));

vi.mock('@/lib/api/exam-service', () => ({
  examService: {
    getExams: vi.fn().mockResolvedValue({
      count: 1,
      results: [
        {
          id: 'exam-1',
          title: 'অর্ধবার্ষিক গণিত পরীক্ষা',
          exam_type_id: 'type-1',
          exam_type_name: 'অর্ধবার্ষিক',
          academic_year_id: 'year-1',
          academic_year_name: '2026',
          class_id: 'class-1',
          class_name: '১০ম শ্রেণি (ক শাখা)',
          subject_id: 'subject-1',
          subject_name: 'সাধারণ গণিত',
          exam_date: '2026-06-15',
          maximum_marks: '100.00',
          status: 'DRAFT',
          created_by_id: 11,
          created_by_name: 'শিক্ষক',
          published_at: null,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
    }),
    getExamTypes: vi.fn().mockResolvedValue([
      {
        id: 'type-1',
        name: 'অর্ধবার্ষিক',
        requires_head_teacher_approval: true,
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ]),
    createExam: vi.fn(),
    updateExam: vi.fn(),
    createExamType: vi.fn(),
  },
  examMarksService: {
    getMarks: vi.fn().mockResolvedValue({ exam_id: 'exam-1', results: [] }),
    saveMarks: vi.fn().mockResolvedValue({ created: 0, updated: 0 }),
    submitExam: vi.fn(),
    approveExam: vi.fn(),
    rejectExam: vi.fn(),
    publishExam: vi.fn(),
    getResults: vi.fn().mockResolvedValue({
      exam_id: 'exam-1',
      title: 'অর্ধবার্ষিক গণিত পরীক্ষা',
      status: 'PUBLISHED',
      published_at: '2026-06-20T00:00:00Z',
      maximum_marks: '100.00',
      results: [],
    }),
    getMyResults: vi.fn().mockResolvedValue({ results: [] }),
  },
}));

vi.mock('@/lib/api/leave-service', () => ({
  leaveService: {
    getLeaveApplications: vi.fn().mockResolvedValue({
      count: 2,
      results: [
        {
          id: 'leave-student',
          applicant_type: 'STUDENT',
          applicant_name: 'সাকিব হাসান',
          applicant_role: 'STUDENT',
          student_profile: 'student-1',
          student_name: 'সাকিব হাসান',
          student_code: 'ST-2026-1001',
          start_date: '2026-11-17',
          end_date: '2026-11-18',
          days_count: 2,
          reason: 'তীব্র জ্বর',
          status: 'PENDING',
          submitted_at: '2026-11-15T00:00:00Z',
          decided_at: null,
          created_at: '2026-11-15T00:00:00Z',
          updated_at: '2026-11-15T00:00:00Z',
          decisions: [],
        },
        {
          id: 'leave-teacher',
          applicant_type: 'TEACHER',
          applicant_name: 'মোঃ জহিরুল হক',
          applicant_role: 'TEACHER',
          student_profile: null,
          student_name: '',
          student_code: '',
          start_date: '2026-11-20',
          end_date: '2026-11-21',
          days_count: 2,
          reason: 'পারিবারিক জরুরি প্রয়োজন',
          status: 'PENDING',
          submitted_at: '2026-11-15T00:00:00Z',
          decided_at: null,
          created_at: '2026-11-15T00:00:00Z',
          updated_at: '2026-11-15T00:00:00Z',
          decisions: [],
        },
      ],
    }),
    approveLeave: vi.fn().mockImplementation((id) =>
      Promise.resolve({
        id,
        applicant_type: 'STUDENT',
        applicant_name: 'সাকিব হাসান',
        applicant_role: 'STUDENT',
        student_profile: 'student-1',
        student_name: 'সাকিব হাসান',
        student_code: 'ST-2026-1001',
        start_date: '2026-11-17',
        end_date: '2026-11-18',
        days_count: 2,
        reason: 'তীব্র জ্বর',
        status: 'APPROVED',
        submitted_at: '2026-11-15T00:00:00Z',
        decided_at: '2026-11-16T00:00:00Z',
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-16T00:00:00Z',
        decisions: [],
      }),
    ),
    rejectLeave: vi.fn().mockResolvedValue({}),
    withdrawLeave: vi.fn().mockResolvedValue({}),
    createLeave: vi.fn().mockResolvedValue({
      id: 'leave-new',
      applicant_type: 'STUDENT',
      applicant_name: 'সাকিব হাসান',
      applicant_role: 'STUDENT',
      student_profile: 'student-1',
      student_name: 'সাকিব হাসান',
      student_code: 'ST-2026-1001',
      start_date: '2026-12-01',
      end_date: '2026-12-02',
      days_count: 2,
      reason: 'পরীক্ষার আগে বিশ্রাম',
      status: 'PENDING',
      submitted_at: '2026-11-16T00:00:00Z',
      decided_at: null,
      created_at: '2026-11-16T00:00:00Z',
      updated_at: '2026-11-16T00:00:00Z',
      decisions: [],
    }),
  },
}));

vi.mock('@/lib/api/attendance-service', () => ({
  attendanceService: {
    getPeriods: vi.fn().mockResolvedValue([
      {
        id: 'period-1',
        name: 'Period 1',
        period_number: 1,
        start_time: '08:00:00',
        end_time: '08:45:00',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ]),
    getRecords: vi.fn().mockResolvedValue({ count: 0, results: [] }),
    bulkRecord: vi.fn().mockResolvedValue({ created: 2, updated: 0, unchanged: 0, rejected: 0 }),
    getSummary: vi.fn().mockResolvedValue({ count: 0, from: null, to: null, results: [] }),
    createPeriod: vi.fn(),
    updatePeriod: vi.fn(),
    deletePeriod: vi.fn(),
  },
}));

vi.mock('@/lib/api/student-document-service', () => ({
  studentDocumentService: {
    getDocuments: vi.fn().mockResolvedValue({
      count: 1,
      results: [
        {
          id: 'doc-1',
          student: {
            id: 'student-1',
            student_id: 'ST-2026-1001',
            name_bn: 'আব্দুর রহমান',
            name_en: 'Abdur Rahman',
            display_name: 'আব্দুর রহমান',
          },
          document_type: 'BIRTH_CERTIFICATE',
          description: '',
          file: {
            id: 'file-1',
            original_filename: 'birth.pdf',
            detected_mime_type: 'application/pdf',
            size_bytes: 400000,
          },
          uploaded_by_id: 11,
          uploaded_by_name: 'প্রধান শিক্ষক',
          created_at: '2026-11-17T11:00:00Z',
          updated_at: '2026-11-17T11:00:00Z',
        },
      ],
    }),
    createDocument: vi.fn(),
    deleteDocument: vi.fn(),
    triggerBrowserDownload: vi.fn().mockResolvedValue('http://localhost/media/doc.pdf'),
  },
}));

vi.mock('@/lib/api/note-service', () => ({
  noteService: {
    getNotes: vi.fn().mockResolvedValue({
      count: 1,
      results: [
        {
          id: 'note-1',
          title: 'পদার্থবিজ্ঞান ৪র্থ অধ্যায়: কাজ, ক্ষমতা ও শক্তি',
          description: '',
          content_type: 'PDF',
          text_content: '',
          class_id: 'class-1',
          class_name: '১০ম শ্রেণি',
          subject_id: 'subject-1',
          subject_name: 'পদার্থবিজ্ঞান',
          created_by_id: 11,
          created_by_name: 'শিক্ষক',
          file: {
            id: 'file-1',
            original_filename: 'physics.pdf',
            detected_mime_type: 'application/pdf',
            size_bytes: 2400000,
          },
          visibility_status: 'PUBLISHED',
          can_edit: true,
          can_delete: true,
          created_at: '2026-11-15T10:00:00Z',
          updated_at: '2026-11-15T10:00:00Z',
        },
      ],
    }),
    createNote: vi.fn(),
    deleteNote: vi.fn(),
    triggerBrowserDownload: vi.fn().mockResolvedValue('http://localhost/media/signed.pdf'),
  },
}));

vi.mock('@/lib/api/student-service', () => ({
  studentService: {
    getStudents: vi.fn().mockResolvedValue({
      count: 2,
      results: [
        {
          id: 'profile-1',
          institution_id: 1,
          user_id: 11,
          student_id: 'ST-2026-1001',
          admission_number: 'ADM-001',
          name_bn: 'আব্দুর রহমান',
          name_en: 'Abdur Rahman',
          display_name: 'আব্দুর রহমান',
          phone_number: '+8801900000011',
          date_of_birth: null,
          gender: 'MALE',
          blood_group: 'UNKNOWN',
          emergency_contact: '',
          address: '',
          status: 'ACTIVE',
          is_archived: false,
          archived_at: null,
          archived_reason: '',
          class_id: 'class-1',
          class_name: '১০ম শ্রেণি (ক শাখা)',
          academic_year_id: 'year-1',
          academic_year_name: '2026',
          roll_number: '01',
          primary_guardian_name: 'মোঃ করিম',
          primary_guardian_phone: '01811000101',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'profile-2',
          institution_id: 1,
          user_id: 12,
          student_id: 'ST-2026-1002',
          admission_number: 'ADM-002',
          name_bn: 'ফাতেমা আক্তার',
          name_en: 'Fatema Akter',
          display_name: 'ফাতেমা আক্তার',
          phone_number: '+8801900000012',
          date_of_birth: null,
          gender: 'FEMALE',
          blood_group: 'UNKNOWN',
          emergency_contact: '',
          address: '',
          status: 'ACTIVE',
          is_archived: false,
          archived_at: null,
          archived_reason: '',
          class_id: 'class-1',
          class_name: '১০ম শ্রেণি (ক শাখা)',
          academic_year_id: 'year-1',
          academic_year_name: '2026',
          roll_number: '02',
          primary_guardian_name: 'মোঃ রহিম',
          primary_guardian_phone: '01811000102',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
    }),
    createStudent: vi.fn().mockResolvedValue({
      id: 'profile-new',
      user_id: 99,
      student_id: 'ST-2026-1099',
      name_bn: 'নতুন শিক্ষার্থী',
      name_en: 'New Student',
      created_at: '2026-01-01T00:00:00Z',
    }),
    updateStudent: vi.fn().mockResolvedValue({ id: 'profile-1', status: 'INACTIVE' }),
    archiveStudent: vi.fn().mockResolvedValue({ message: 'archived' }),
  },
}));

vi.mock('@/lib/api/academic-service', () => {
  const enrollmentRows = [
    {
      id: 'enr-1',
      student: 11,
      student_name: 'আব্দুর রহমান',
      academic_year: 'year-1',
      class_grade: 'class-1',
      class_name: '১০ম শ্রেণি (ক শাখা)',
      roll_number: '01',
      status: 'ACTIVE',
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'enr-2',
      student: 12,
      student_name: 'ফাতেমা আক্তার',
      academic_year: 'year-1',
      class_grade: 'class-1',
      class_name: '১০ম শ্রেণি (ক শাখা)',
      roll_number: '02',
      status: 'ACTIVE',
      created_at: '2026-01-01T00:00:00Z',
    },
  ];
  return {
    academicService: {
      getClasses: vi.fn().mockImplementation((params?: { class_type?: string }) =>
        Promise.resolve(
          params?.class_type === 'COACHING_BATCH'
            ? [
                {
                  id: 'batch-1',
                  name: 'উচ্চতর গণিত স্পেশাল ব্যাচ',
                  academic_year: 'year-1',
                  capacity: 35,
                  is_active: true,
                },
              ]
            : [
                {
                  id: 'class-1',
                  name: '১০ম শ্রেণি (ক শাখা)',
                  academic_year: 'year-1',
                  capacity: 50,
                  sort_order: 10,
                  is_active: true,
                },
              ],
        ),
      ),
      getAcademicYears: vi.fn().mockResolvedValue([
        {
          id: 'year-1',
          name: '2026',
          start_date: '2026-01-01',
          end_date: '2026-12-31',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'year-2',
          name: '2025',
          start_date: '2025-01-01',
          end_date: '2025-12-31',
          is_active: false,
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T00:00:00Z',
        },
      ]),
      getHolidays: vi.fn().mockResolvedValue([
        {
          id: 'hol-1',
          name: 'আন্তর্জাতিক মাতৃভাষা দিবস',
          start_date: '2026-02-21',
          end_date: '2026-02-21',
          holiday_type: 'NATIONAL',
          description: 'সরকারি ছুটি',
        },
        {
          id: 'hol-2',
          name: 'পবিত্র ঈদুল ফিতর',
          start_date: '2026-03-19',
          end_date: '2026-03-21',
          holiday_type: 'RELIGIOUS',
          description: 'ধর্মীয় ছুটি',
        },
      ]),
      getEnrollments: vi.fn().mockResolvedValue(enrollmentRows),
      getCurrentInstitution: vi.fn().mockResolvedValue({
        id: 1,
        name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
        code: 'loadtest-school',
        institution_type: 'SCHOOL',
        status: 'ACTIVE',
        contact_phone: '01711000001',
        contact_email: 'info@example.edu.bd',
        address: 'Dhaka',
        settings: { plan: 'PREMIUM' },
      }),
      updateInstitution: vi.fn().mockResolvedValue({
        id: 1,
        name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
        code: 'loadtest-school',
        institution_type: 'SCHOOL',
        status: 'ACTIVE',
      }),
      promoteStudent: vi.fn().mockResolvedValue({ id: 'enr-new', status: 'ACTIVE' }),
      bulkPromote: vi.fn().mockResolvedValue({ promoted: 2 }),
      withdrawStudent: vi.fn().mockResolvedValue({ id: 'enr-1', status: 'WITHDRAWN' }),
      createClass: vi.fn().mockResolvedValue({
        id: 'class-new',
        name: '৭ম শ্রেণি',
        academic_year: 'year-1',
        capacity: 45,
        sort_order: 7,
        is_active: true,
      }),
      archiveClass: vi.fn().mockResolvedValue({ id: 'class-1', is_active: false }),
      updateClass: vi.fn().mockImplementation((id: string, payload: Record<string, unknown>) =>
        Promise.resolve({
          id,
          name: payload.name ?? '১০ম শ্রেণি (ক শাখা)',
          academic_year: 'year-1',
          capacity: payload.capacity ?? 50,
          sort_order: payload.sort_order ?? 10,
          is_active: payload.is_active ?? true,
        }),
      ),
      createHoliday: vi.fn().mockResolvedValue({
        id: 'hol-new',
        name: 'নতুন ছুটি',
        start_date: '2026-05-01',
        end_date: '2026-05-01',
        holiday_type: 'INSTITUTIONAL',
      }),
      deleteHoliday: vi.fn().mockResolvedValue({}),
      createAcademicYear: vi.fn().mockResolvedValue({
        id: 'year-new',
        name: '2027',
        start_date: '2027-01-01',
        end_date: '2027-12-31',
        is_active: false,
      }),
      activateAcademicYear: vi.fn().mockResolvedValue({}),
      archiveAcademicYear: vi.fn().mockResolvedValue({}),
      getInstitutionMemberships: vi.fn().mockResolvedValue([]),
      getPendingMemberships: vi.fn().mockResolvedValue([]),
      approveMembership: vi.fn().mockResolvedValue({}),
      rejectMembership: vi.fn().mockResolvedValue({}),
    },
  };
});

vi.mock('@/lib/api/teacher-service', () => {
  const rows = [
    {
      membership_id: 1,
      profile_id: 'teacher-profile-1',
      user_id: 11,
      name_bn: 'মাওলানা রফিকুল ইসলাম',
      name_en: 'Maulana Rafiqul Islam',
      phone_number: '+8801711100001',
      role: 'HEAD_TEACHER',
      designation: 'Assistant Head Teacher',
      employee_code: 'EMP-000',
      status: 'ACTIVE',
      joined_at: '2018-01-01T00:00:00Z',
      subjects: [{ id: 'subject-1', name: 'ইসলাম ও নৈতিক শিক্ষা', code: 'ISL' }],
    },
    {
      membership_id: 2,
      profile_id: 'teacher-profile-2',
      user_id: 12,
      name_bn: 'আহমেদ জিয়া',
      name_en: 'Ahmed Zia',
      phone_number: '+8801711100004',
      role: 'TEACHER',
      designation: 'Assistant Teacher (Physics)',
      employee_code: 'EMP-003',
      status: 'ACTIVE',
      joined_at: '2020-02-01T00:00:00Z',
      subjects: [{ id: 'subject-2', name: 'পদার্থবিজ্ঞান', code: 'PHY' }],
    },
    {
      membership_id: 3,
      profile_id: null,
      user_id: 13,
      name_bn: '',
      name_en: 'Staff Hasan',
      phone_number: '+8801711100009',
      role: 'AUTHORIZED_STAFF',
      designation: '',
      employee_code: '',
      status: 'ACTIVE',
      joined_at: '2026-01-04T00:00:00Z',
      subjects: [],
    },
  ];

  return {
    teacherService: {
      getTeachers: vi.fn().mockResolvedValue({ count: rows.length, results: rows }),
      createTeacher: vi.fn(),
      getTeacher: vi.fn(),
      updateTeacher: vi.fn(),
      deactivateTeacher: vi.fn(),
      reactivateTeacher: vi.fn(),
      getTeacherSubjects: vi.fn(),
      assignSubject: vi.fn(),
      unassignSubject: vi.fn(),
      getSubjects: vi.fn().mockResolvedValue({ count: 0, results: [] }),
      createSubject: vi.fn(),
      updateSubject: vi.fn(),
      deactivateSubject: vi.fn(),
      ensureSubjects: vi.fn().mockResolvedValue([]),
    },
  };
});

vi.mock('@/lib/api/class-subject-service', () => ({
  classSubjectService: {
    list: vi.fn().mockResolvedValue({ count: 0, results: [] }),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
    getTimetableEntries: vi.fn().mockResolvedValue({ count: 0, results: [] }),
    assignTeacher: vi.fn(),
    unassignTeacher: vi.fn(),
  },
}));

vi.mock('@/lib/api/timetable-service', () => ({
  timetableService: {
    getAssignments: vi.fn().mockResolvedValue({ count: 0, results: [] }),
    createAssignment: vi.fn(),
    updateAssignment: vi.fn(),
    deleteAssignment: vi.fn(),
  },
}));

vi.mock('@/lib/api/subscription-service', () => ({
  subscriptionService: {
    getSnapshot: vi.fn().mockResolvedValue({
      institution_id: 1,
      plan: null,
      entitlements: {},
      usage: {},
      storage: {
        used_bytes: 0,
        limit_bytes: 104857600,
        remaining_bytes: 104857600,
        unlimited: false,
        plan: null,
        source: 'FREE',
      },
      assignment: null,
    }),
  },
}));

function renderWithProviders(
  ui: React.ReactElement,
  {
    initialRole = 'HEAD_TEACHER',
    locale = 'bn',
  }: { initialRole?: UserRole; locale?: 'bn' | 'en' } = {},
) {
  return render(
    <I18nProvider initialLocale={locale}>
      <SessionProvider initialRole={initialRole}>{ui}</SessionProvider>
    </I18nProvider>,
  );
}

describe('Release One Feature Screens & Workflows (OCE-102 / M6.6)', () => {
  describe('StudentsWorkflow', () => {
    it('renders the student directory with a working search field', async () => {
      renderWithProviders(<StudentsWorkflow />);

      // The roster is API-driven; no fixture rows are shipped in production.
      const searchInput = screen.getByLabelText('শিক্ষার্থী খুঁজুন');
      fireEvent.change(searchInput, { target: { value: 'ফাতেমা' } });
      expect(searchInput).toHaveValue('ফাতেমা');

      expect(await screen.findByText(/মোট তালিকাভুক্ত শিক্ষার্থী|Total Enrolled/)).toBeInTheDocument();
    });

    it('opens student details drawer and toggles status', async () => {
      renderWithProviders(<StudentsWorkflow />);

      await screen.findByText(/ST-2026-1001/);
      const detailsButtons = screen.getAllByText('বিস্তারিত');
      fireEvent.click(detailsButtons[0]);

      expect(screen.getByText('শিক্ষার্থীর ব্যক্তিগত ও প্রাতিষ্ঠানিক তথ্য')).toBeInTheDocument();
      expect(screen.getByText('নিষ্ক্রিয় করুন')).toBeInTheDocument();

      fireEvent.click(screen.getByText('নিষ্ক্রিয় করুন'));
      expect(await screen.findByText('সক্রিয় করুন')).toBeInTheDocument();
    });

    it('validates required fields in student enrollment form', () => {
      renderWithProviders(<StudentsWorkflow />);

      fireEvent.click(screen.getByText('শিক্ষার্থী ভর্তি'));
      expect(screen.getByText('নতুন শিক্ষার্থী ভর্তি ও তথ্যভুক্তি')).toBeInTheDocument();

      fireEvent.click(screen.getByText('ভর্তি সম্পন্ন করুন'));
      expect(screen.getAllByText('শিক্ষার্থীর বাংলা নাম আবশ্যক').length).toBeGreaterThan(0);
    });

    it('promotes student to next class and target academic year (OCE-80)', async () => {
      renderWithProviders(<StudentsWorkflow />);

      await screen.findByText(/ST-2026-1001/);
      const detailsButtons = screen.getAllByText('বিস্তারিত');
      fireEvent.click(detailsButtons[0]);

      const promoteBtn = screen.getByText('পরবর্তী শ্রেণিতে উত্তীর্ণ (Promote)');
      fireEvent.click(promoteBtn);

      expect(screen.getByText('শিক্ষার্থী প্রমোশন ও শ্রেণি পরিবর্তন')).toBeInTheDocument();

      const confirmBtn = screen.getByText('প্রমোশন সম্পন্ন করুন');
      fireEvent.click(confirmBtn);

      expect(await screen.findByText(/সফলভাবে.*উত্তীর্ণ ও প্রমোশন করা হয়েছে/)).toBeInTheDocument();
    });

    it('withdraws student enrollment and updates status (OCE-80)', async () => {
      renderWithProviders(<StudentsWorkflow />);

      await screen.findByText(/ST-2026-1001/);
      const detailsButtons = screen.getAllByText('বিস্তারিত');
      fireEvent.click(detailsButtons[0]);

      const withdrawBtn = screen.getByText('ভর্তি প্রত্যাহার (Withdraw)');
      fireEvent.click(withdrawBtn);

      expect(
        await screen.findByText(/ভর্তি রেকর্ড প্রত্যাহার \(Withdrawn\) হিসেবে চিহ্নিত হয়েছে/),
      ).toBeInTheDocument();
    });

    it('performs bulk cohort promotion across academic years (OCE-80)', async () => {
      renderWithProviders(<StudentsWorkflow />);

      const bulkBtn = screen.getByText('ব্যাচ প্রমোশন');
      fireEvent.click(bulkBtn);

      expect(screen.getByText('ব্যাচ ও সামগ্রিক শ্রেণি প্রমোশন')).toBeInTheDocument();

      const confirmBulkBtn = screen.getByText('ব্যাচ প্রমোশন নিশ্চিত করুন');
      fireEvent.click(confirmBulkBtn);

      expect(
        await screen.findByText(/হতে সকল সক্রিয় শিক্ষার্থীকে.*ব্যাচ প্রমোশন সম্পন্ন হয়েছে/),
      ).toBeInTheDocument();
    });

    it('renders the secondary contact phone field in its own aligned row with a phone placeholder', async () => {
      renderWithProviders(<StudentsWorkflow />);

      fireEvent.click(await screen.findByText('শিক্ষার্থী ভর্তি'));

      const secondaryInput = screen.getByLabelText('বিকল্প যোগাযোগ নম্বর (ঐচ্ছিক)');
      expect(secondaryInput).toHaveAttribute('placeholder', 'যেমন: 019XXXXXXXX');
      expect(screen.getByLabelText('শিক্ষার্থীর লগইন মোবাইল (ঐচ্ছিক)')).toHaveAttribute(
        'placeholder',
        '018XXXXXXXX',
      );
    });
  });

  describe('TeachersWorkflow', () => {
    it('renders the live faculty directory and filters by role', async () => {
      renderWithProviders(<TeachersWorkflow />);

      expect(await screen.findByText('মাওলানা রফিকুল ইসলাম')).toBeInTheDocument();
      expect(screen.getByText('আহমেদ জিয়া')).toBeInTheDocument();

      const roleSelect = screen.getByLabelText('পদবি ফিল্টার');
      fireEvent.change(roleSelect, { target: { value: 'HEAD_TEACHER' } });

      expect(screen.getByText('মাওলানা রফিকুল ইসলাম')).toBeInTheDocument();
      expect(screen.queryByText('আহমেদ জিয়া')).not.toBeInTheDocument();
    });

    it('opens the teacher profile drawer with specialisations and employee code', async () => {
      renderWithProviders(<TeachersWorkflow />);

      await screen.findByText('মাওলানা রফিকুল ইসলাম');
      const profileButtons = screen.getAllByText('প্রোফাইল');
      fireEvent.click(profileButtons[0]);

      expect(screen.getByText('পাঠদানের বিষয়সমূহ (Subjects Taught)')).toBeInTheDocument();
      expect(screen.getByText('কর্মী কোড')).toBeInTheDocument();
      expect(screen.queryByText('দায়িত্বপ্রাপ্ত শ্রেণিসমূহ (Assigned Classes)')).not.toBeInTheDocument();
    });
  });

  describe('ClassesWorkflow & BatchesWorkflow', () => {
    it('renders school classes from the API, not demo fixtures', async () => {
      renderWithProviders(<ClassesWorkflow />);

      expect(await screen.findByText('১০ম শ্রেণি (ক শাখা)')).toBeInTheDocument();
      expect(screen.getByText(/মোট 1টি শ্রেণি/)).toBeInTheDocument();
      expect(screen.queryByText('৯ম শ্রেণি')).not.toBeInTheDocument();
    });

    it('renders coaching batches from the API with real capacity', async () => {
      renderWithProviders(<BatchesWorkflow />, { initialRole: 'COACHING_DIRECTOR' });

      expect(await screen.findByText('উচ্চতর গণিত স্পেশাল ব্যাচ')).toBeInTheDocument();
      expect(screen.getByText(/আসন সক্ষমতা/)).toBeInTheDocument();
      expect(screen.getByText(/35/)).toBeInTheDocument();
      expect(screen.queryByText('পদার্থবিজ্ঞান বোর্ড প্রস্তুতি ব্যাচ')).not.toBeInTheDocument();
    });

    it('enforces DEC-05 invariant: does NOT expose section management in UI', async () => {
      renderWithProviders(<ClassesWorkflow />);

      // DEC-05: Sections in data model only, must NOT be exposed in Release One UI
      expect(screen.queryByText('শাখা সমূহ')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('শাখার নাম *')).not.toBeInTheDocument();
      expect(screen.getByText('বিদ্যালয়ের শ্রেণি কাঠামো ব্যবস্থাপনা')).toBeInTheDocument();
      expect(await screen.findByText(/আসন সক্ষমতা/)).toBeInTheDocument();
    });

    it('archives an active class and updates status (OCE-80)', async () => {
      renderWithProviders(<ClassesWorkflow />);

      await screen.findByText('১০ম শ্রেণি (ক শাখা)');
      const archiveButtons = screen.getAllByText('আর্কাইভ');
      fireEvent.click(archiveButtons[0]);

      expect(await screen.findByText('শ্রেণি সফলভাবে আর্কাইভ করা হয়েছে।')).toBeInTheDocument();
    });

    it('opens the edit dialog when a class card is clicked and saves changes', async () => {
      renderWithProviders(<ClassesWorkflow />);

      fireEvent.click(await screen.findByText('১০ম শ্রেণি (ক শাখা)'));
      expect(await screen.findByText('শ্রেণি সম্পাদনা করুন')).toBeInTheDocument();

      const nameInput = screen.getByLabelText(/শ্রেণির নাম/);
      expect(nameInput).toHaveValue('১০ম শ্রেণি (ক শাখা)');

      // Regression: typing in a dialog must keep focus in the input, not jump
      // to the close button after each render.
      nameInput.focus();
      fireEvent.change(nameInput, { target: { value: 'নবম শ্রেণি' } });
      expect(document.activeElement).toBe(nameInput);
      fireEvent.change(nameInput, { target: { value: 'নবম শ্রেণি (ক)' } });
      expect(nameInput).toHaveValue('নবম শ্রেণি (ক)');

      fireEvent.click(screen.getByRole('button', { name: 'পরিবর্তন সংরক্ষণ করুন' }));

      await waitFor(() =>
        expect(academicService.updateClass).toHaveBeenCalledWith(
          'class-1',
          expect.objectContaining({
            name: 'নবম শ্রেণি (ক)',
            sort_order: 10,
            is_active: true,
          }),
        ),
      );
      expect(await screen.findByText(/সফলভাবে আপডেট হয়েছে/)).toBeInTheDocument();
    });
  });

  describe('TimetableWorkflow (D78 cascade)', () => {
    const links = [
      {
        id: 'cs-1',
        institution_id: 1,
        class_id: 'class-1',
        class_name: '১০ম শ্রেণি (ক শাখা)',
        academic_year_id: 'year-1',
        subject_id: 'subject-1',
        subject_name: 'গণিত',
        subject_code: 'MATH',
        is_active: true,
        deactivated_at: null,
        teachers: [
          {
            id: 'cst-1',
            teacher_membership_id: 1,
            teacher_name: 'মাওলানা রফিকুল ইসলাম',
            teacher_phone: '+8801711100001',
            role: 'TEACHER',
            is_active: true,
            deactivated_at: null,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'cs-2',
        institution_id: 1,
        class_id: 'class-2',
        class_name: '৯ম শ্রেণি',
        academic_year_id: 'year-1',
        subject_id: 'subject-2',
        subject_name: 'পদার্থবিজ্ঞান',
        subject_code: 'PHY',
        is_active: true,
        deactivated_at: null,
        teachers: [
          {
            id: 'cst-2',
            teacher_membership_id: 2,
            teacher_name: 'শিক্ষক করিম',
            teacher_phone: '+8801711100002',
            role: 'TEACHER',
            is_active: true,
            deactivated_at: null,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ];

    it('cascades class to class-subject to eligible teacher', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValue({ count: 2, results: links });
      vi.mocked(academicService.getClasses).mockResolvedValueOnce([
        {
          id: 'class-1',
          institution_id: 1,
          name: '১০ম শ্রেণি (ক শাখা)',
          academic_year: 'year-1',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'class-2',
          institution_id: 1,
          name: '৯ম শ্রেণি',
          academic_year: 'year-1',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]);

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByText('রুটিন এন্ট্রি যোগ করুন'));

      const subjectSelect = screen.getByLabelText('বিষয়') as HTMLSelectElement;
      expect(subjectSelect.value).toBe('subject-1');
      expect(within(subjectSelect).queryByText('পদার্থবিজ্ঞান')).not.toBeInTheDocument();
      expect(screen.getByLabelText('শিক্ষক')).toHaveValue('1');

      fireEvent.change(screen.getByLabelText('শ্রেণি'), { target: { value: 'class-2' } });

      expect((screen.getByLabelText('বিষয়') as HTMLSelectElement).value).toBe('subject-2');
      expect(screen.getByLabelText('শিক্ষক')).toHaveValue('2');
      expect(
        within(screen.getByLabelText('শিক্ষক') as HTMLSelectElement).getByText('শিক্ষক করিম'),
      ).toBeInTheDocument();
    });

    it('keeps the form values and shows the concrete conflict message on save failure', async () => {
      const { ApiError } = await import('@/lib/api/errors');
      vi.mocked(classSubjectService.list).mockResolvedValue({ count: 1, results: [links[0]] });
      vi.mocked(timetableService.createAssignment).mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Request failed with status 400',
          details: {
            slot: [
              'Teacher মাওলানা রফিকুল ইসলাম already teaches ৯ম শ্রেণি on Sunday from 08:30 to 09:15.',
            ],
          },
        }),
      );

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByText('রুটিন এন্ট্রি যোগ করুন'));
      fireEvent.change(screen.getByLabelText('বার'), { target: { value: '6' } });
      fireEvent.click(screen.getByText('সংরক্ষণ করুন'));

      expect((await screen.findAllByText(/রুটিন সংরক্ষণ ব্যর্থ/)).length).toBeGreaterThan(0);
      expect(
        (await screen.findAllByText(/Teacher মাওলানা রফিকুল ইসলাম already teaches ৯ম শ্রেণি/)).length,
      ).toBeGreaterThan(0);
      expect(screen.queryByText(/Request failed with status 400/)).not.toBeInTheDocument();
      expect(screen.getByText('রুটিন এন্ট্রি তৈরি')).toBeInTheDocument();
      expect(screen.getByLabelText('বার')).toHaveValue('6');
      expect(screen.getByLabelText('বিষয়')).toHaveValue('subject-1');
    });

    const assignmentRow = {
      id: 'tt-1',
      academic_year_id: 'year-1',
      academic_year_name: '2026',
      class_id: 'class-1',
      class_name: '১০ম শ্রেণি (ক শাখা)',
      subject_id: 'subject-1',
      subject_name: 'গণিত',
      teacher_membership_id: 1,
      teacher_name: 'মাওলানা রফিকুল ইসলাম',
      period: 'period-1',
      period_name: 'Period 1',
      period_number: 1,
      start_time: '08:00:00',
      end_time: '08:45:00',
      weekday: 0,
      effective_from: null,
      effective_to: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };

    const periodRow = {
      id: 'period-1',
      name: 'Period 1',
      period_number: 1,
      start_time: '08:00:00',
      end_time: '08:45:00',
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };

    const mockGrid = (results: (typeof assignmentRow)[]) =>
      vi
        .mocked(timetableService.getAssignments)
        .mockImplementation((params) =>
          Promise.resolve(
            params?.period_id ? { count: 0, results: [] } : { count: results.length, results },
          ),
        );

    it('renders a period-by-day grid and creates an entry from an empty cell', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValue({ count: 1, results: links });
      mockGrid([assignmentRow]);
      vi.mocked(timetableService.createAssignment).mockResolvedValue(assignmentRow);

      renderWithProviders(<TimetableWorkflow />);

      expect(await screen.findByRole('table')).toBeInTheDocument();
      expect(screen.getByText('সোমবার')).toBeInTheDocument();
      expect((await screen.findAllByText('গণিত')).length).toBeGreaterThan(0);
      expect(screen.getAllByText('মাওলানা রফিকুল ইসলাম').length).toBeGreaterThan(0);

      fireEvent.click(screen.getByRole('button', { name: /মঙ্গলবার · Period 1/ }));

      // The cell dialog only exposes subject and teacher; class, period, weekday and
      // effective dates are implied by the clicked cell.
      expect(screen.queryByLabelText('বার')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('পিরিয়ড')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('শ্রেণি')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('শিক্ষাবর্ষ')).not.toBeInTheDocument();
      expect(screen.getByLabelText('বিষয়')).toHaveValue('subject-1');
      expect(screen.getByLabelText('শিক্ষক')).toHaveValue('1');

      fireEvent.click(screen.getByText('সংরক্ষণ করুন'));
      await waitFor(() =>
        expect(timetableService.createAssignment).toHaveBeenCalledWith(
          expect.objectContaining({
            academic_year_id: 'year-1',
            class_id: 'class-1',
            subject_id: 'subject-1',
            teacher_membership_id: 1,
            period_id: 'period-1',
            weekday: 1,
          }),
        ),
      );
    });

    it('disables teachers already teaching another class in the same period', async () => {
      const linksWithTwoTeachers = [
        {
          ...links[0],
          teachers: [
            ...links[0].teachers,
            {
              id: 'cst-extra',
              teacher_membership_id: 2,
              teacher_name: 'আহমেদ জিয়া',
              teacher_phone: '+8801711100004',
              role: 'TEACHER',
              is_active: true,
              deactivated_at: null,
              created_at: '2026-01-01T00:00:00Z',
            },
          ],
        },
      ];
      vi.mocked(classSubjectService.list).mockResolvedValue({
        count: 1,
        results: linksWithTwoTeachers,
      });
      vi.mocked(timetableService.getAssignments).mockImplementation((params) =>
        Promise.resolve(
          params?.period_id
            ? {
                count: 1,
                results: [
                  {
                    ...assignmentRow,
                    id: 'tt-busy',
                    class_id: 'class-2',
                    class_name: '৯ম শ্রেণি',
                    weekday: 1,
                    period: 'period-1',
                    teacher_membership_id: 1,
                    teacher_name: 'মাওলানা রফিকুল ইসলাম',
                  },
                ],
              }
            : { count: 1, results: [assignmentRow] },
        ),
      );

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByRole('button', { name: /মঙ্গলবার · Period 1/ }));

      const teacherSelect = await waitFor(() => {
        const select = screen.getByLabelText('শিক্ষক') as HTMLSelectElement;
        expect(select.value).toBe('2');
        return select;
      });
      expect(
        within(teacherSelect)
          .getByText(/মাওলানা রফিকুল ইসলাম —/)
          .closest('option'),
      ).toBeDisabled();
      expect(within(teacherSelect).getByText('আহমেদ জিয়া').closest('option')).not.toBeDisabled();
      expect((await screen.findAllByText(/অন্য ক্লাসে ব্যস্ত/)).length).toBeGreaterThan(0);
    });

    it('assigns a new teacher while creating a routine when the subject has none', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValue({
        count: 1,
        results: [{ ...links[0], teachers: [] }],
      });
      mockGrid([assignmentRow]);
      vi.mocked(classSubjectService.assignTeacher).mockResolvedValue({
        id: 'cst-new',
        teacher_membership_id: 2,
        teacher_name: 'আহমেদ জিয়া',
        teacher_phone: '+8801711100004',
        role: 'TEACHER',
        is_active: true,
        deactivated_at: null,
        created_at: '2026-01-01T00:00:00Z',
      });

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByRole('button', { name: /মঙ্গলবার · Period 1/ }));
      fireEvent.click(await screen.findByText('নতুন শিক্ষক যোগ করুন'));

      fireEvent.change(screen.getByLabelText('নতুন শিক্ষক'), { target: { value: '2' } });
      fireEvent.click(screen.getByRole('button', { name: 'যোগ করুন' }));

      await waitFor(() =>
        expect(classSubjectService.assignTeacher).toHaveBeenCalledWith('cs-1', 2),
      );
      expect(await screen.findByText(/শিক্ষক বিষয়ে যোগ করা হয়েছে/)).toBeInTheDocument();
    });

    it('creates missing periods from the empty-routine box', async () => {
      vi.mocked(timetableService.getAssignments).mockResolvedValue({ count: 0, results: [] });
      vi.mocked(attendanceService.getPeriods).mockResolvedValueOnce([]);
      vi.mocked(attendanceService.createPeriod)
        .mockResolvedValueOnce({
          ...periodRow,
          id: 'period-1',
          name: 'Period 1',
          period_number: 1,
          start_time: '08:00:00',
          end_time: '08:45:00',
        })
        .mockResolvedValueOnce({
          ...periodRow,
          id: 'period-2',
          name: 'Period 2',
          period_number: 2,
          start_time: '08:55:00',
          end_time: '09:40:00',
        });

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByText('রুটিন তৈরি করুন'));
      fireEvent.change(screen.getByLabelText('পিরিয়ড সংখ্যা'), { target: { value: '2' } });
      fireEvent.click(screen.getAllByRole('button', { name: 'রুটিন তৈরি করুন' }).at(-1)!);

      await waitFor(() => expect(attendanceService.createPeriod).toHaveBeenCalledTimes(2));
      expect(attendanceService.createPeriod).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ name: 'Period 1', period_number: 1 }),
      );
      expect(attendanceService.createPeriod).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ name: 'Period 2', period_number: 2 }),
      );
    });

    it('loads teacher-wise assignments when the toggle is used', async () => {
      mockGrid([assignmentRow]);

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByRole('button', { name: 'শিক্ষকভিত্তিক' }));
      await waitFor(() =>
        expect(timetableService.getAssignments).toHaveBeenCalledWith(
          expect.objectContaining({ teacher_membership_id: expect.any(Number) }),
        ),
      );
    });

    it('saves edited period times to the shared period', async () => {
      mockGrid([assignmentRow]);
      vi.mocked(attendanceService.updatePeriod).mockResolvedValue({
        ...periodRow,
        start_time: '07:30:00',
      });
      vi.mocked(attendanceService.getPeriods).mockResolvedValue([
        { ...periodRow, start_time: '07:30:00' },
      ]);

      renderWithProviders(<TimetableWorkflow />);

      const startInput = await screen.findByLabelText('Period 1 শুরু');
      expect(startInput).not.toBeDisabled();
      fireEvent.input(startInput, { target: { value: '07:30' } });
      expect(startInput).toHaveValue('07:30');
      expect(screen.getByRole('button', { name: 'সময় সংরক্ষণ' })).not.toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'সময় সংরক্ষণ' }));

      await waitFor(() =>
        expect(attendanceService.updatePeriod).toHaveBeenCalledWith('period-1', {
          start_time: '07:30',
          end_time: '08:45',
        }),
      );
    });

    it('edits a period from its clickable header', async () => {
      mockGrid([assignmentRow]);
      vi.mocked(attendanceService.getPeriods).mockResolvedValue([periodRow]);
      vi.mocked(attendanceService.updatePeriod).mockResolvedValue({
        ...periodRow,
        name: 'সকালের অ্যাসেম্বলি',
      });

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByRole('button', { name: 'পিরিয়ড সম্পাদনা: Period 1' }));
      fireEvent.change(screen.getByLabelText(/^পিরিয়ডের নাম/), {
        target: { value: 'সকালের অ্যাসেম্বলি' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'সংরক্ষণ' }));

      await waitFor(() =>
        expect(attendanceService.updatePeriod).toHaveBeenCalledWith('period-1', {
          name: 'সকালের অ্যাসেম্বলি',
          start_time: '08:00',
          end_time: '08:45',
          period_number: 1,
          is_active: true,
        }),
      );
      expect(await screen.findByText('পিরিয়ড আপডেট হয়েছে।')).toBeInTheDocument();
    });

    it('creates a single period from the Add period button', async () => {
      mockGrid([assignmentRow]);
      vi.mocked(attendanceService.createPeriod).mockResolvedValue({
        ...periodRow,
        id: 'period-2',
        name: 'পিরিয়ড 2',
        period_number: 2,
        start_time: '08:55:00',
        end_time: '09:40:00',
      });
      vi.mocked(attendanceService.getPeriods)
        .mockResolvedValueOnce([periodRow])
        .mockResolvedValueOnce([
          periodRow,
          {
            ...periodRow,
            id: 'period-2',
            name: 'পিরিয়ড 2',
            period_number: 2,
            start_time: '08:55:00',
            end_time: '09:40:00',
          },
        ]);

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByRole('button', { name: 'পিরিয়ড যোগ' }));
      expect(screen.getByLabelText(/^পিরিয়ডের নাম/)).toHaveValue('পিরিয়ড 2');
      fireEvent.click(screen.getByRole('button', { name: 'সংরক্ষণ' }));

      await waitFor(() =>
        expect(attendanceService.createPeriod).toHaveBeenCalledWith(
          expect.objectContaining({ name: 'পিরিয়ড 2', period_number: 2, is_active: true }),
        ),
      );
      expect(await screen.findByText('নতুন পিরিয়ড তৈরি হয়েছে।')).toBeInTheDocument();
    });

    it('blocks deleting a period that is used by timetable entries', async () => {
      const { ApiError } = await import('@/lib/api/errors');
      mockGrid([assignmentRow]);
      vi.mocked(attendanceService.getPeriods).mockResolvedValue([periodRow]);
      vi.mocked(attendanceService.deletePeriod).mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Request failed with status 400',
          details: {
            period: ['This period is used in timetable entries. Deactivate it instead.'],
          },
        }),
      );

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByRole('button', { name: 'পিরিয়ড সম্পাদনা: Period 1' }));
      fireEvent.click(screen.getByRole('button', { name: 'মুছুন' }));
      fireEvent.click(await screen.findByRole('button', { name: 'মুছে ফেলুন' }));

      await waitFor(() => expect(attendanceService.deletePeriod).toHaveBeenCalledWith('period-1'));
      expect(await screen.findByRole('alert')).toHaveTextContent(/পিরিয়ড মুছে ফেলা যায়নি/);
      expect(
        await screen.findByText(/This period is used in timetable entries/),
      ).toBeInTheDocument();
    });

    it('deletes an unused period after confirmation', async () => {
      mockGrid([assignmentRow]);
      vi.mocked(attendanceService.deletePeriod).mockResolvedValue(undefined);
      vi.mocked(attendanceService.getPeriods)
        .mockResolvedValueOnce([periodRow])
        .mockResolvedValueOnce([]);

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByRole('button', { name: 'পিরিয়ড সম্পাদনা: Period 1' }));
      fireEvent.click(screen.getByRole('button', { name: 'মুছুন' }));
      fireEvent.click(await screen.findByRole('button', { name: 'মুছে ফেলুন' }));

      await waitFor(() => expect(attendanceService.deletePeriod).toHaveBeenCalledWith('period-1'));
      expect(await screen.findByText('পিরিয়ড মুছে ফেলা হয়েছে।')).toBeInTheDocument();
    });

    it('hides management controls and shared period editing from students', async () => {
      vi.mocked(timetableService.getAssignments).mockResolvedValue({
        count: 1,
        results: [assignmentRow],
      });

      renderWithProviders(<TimetableWorkflow />, { initialRole: 'STUDENT' });

      expect(await screen.findByRole('table')).toBeInTheDocument();
      expect(screen.queryByText('রুটিন এন্ট্রি যোগ করুন')).not.toBeInTheDocument();
      expect(screen.queryByText('শ্রেণিভিত্তিক')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Period 1 শুরু')).toBeDisabled();
      expect(screen.queryByRole('button', { name: /মঙ্গলবার · Period 1/ })).not.toBeInTheDocument();
    });

    it('opens the add entry modal even when no periods exist yet', async () => {
      vi.mocked(attendanceService.getPeriods).mockResolvedValue([]);
      vi.mocked(classSubjectService.list).mockResolvedValue({ count: 1, results: [links[0]] });

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByText('রুটিন এন্ট্রি যোগ করুন'));

      expect(await screen.findByText('রুটিন এন্ট্রি তৈরি')).toBeInTheDocument();
    });

    it('schedules the same teacher in a different period on the same day after switching from a busy period', async () => {
      const period3 = {
        ...periodRow,
        id: 'period-3',
        name: 'Period 3',
        period_number: 3,
        start_time: '10:00:00',
        end_time: '10:45:00',
      };
      const physicsLink = {
        ...links[0],
        id: 'cs-phy',
        subject_id: 'subject-3',
        subject_name: 'পদার্থবিজ্ঞান',
        subject_code: 'PHY101',
      };
      vi.mocked(attendanceService.getPeriods).mockResolvedValue([periodRow, period3]);
      vi.mocked(classSubjectService.list).mockResolvedValue({
        count: 2,
        results: [links[0], physicsLink],
      });
      vi.mocked(timetableService.getAssignments).mockImplementation((params) => {
        if (params?.period_id === 'period-1') {
          return Promise.resolve({ count: 1, results: [assignmentRow] });
        }
        if (params?.period_id === 'period-3') {
          return Promise.resolve({ count: 0, results: [] });
        }
        return Promise.resolve({ count: 1, results: [assignmentRow] });
      });
      vi.mocked(timetableService.createAssignment).mockResolvedValue({
        ...assignmentRow,
        id: 'tt-3',
        subject_id: 'subject-3',
        subject_name: 'পদার্থবিজ্ঞান',
        period: 'period-3',
        period_name: 'Period 3',
        period_number: 3,
        start_time: '10:00:00',
        end_time: '10:45:00',
      });

      renderWithProviders(<TimetableWorkflow />);

      fireEvent.click(await screen.findByText('রুটিন এন্ট্রি যোগ করুন'));
      // Switch explicitly to occupied Period 1 first (clears busy teacher), then switch to Period 3
      fireEvent.change(screen.getByLabelText('পিরিয়ড'), { target: { value: 'period-1' } });
      await waitFor(() =>
        expect((screen.getByLabelText('শিক্ষক') as HTMLSelectElement).value).toBe(''),
      );

      fireEvent.change(screen.getByLabelText('বিষয়'), { target: { value: 'subject-3' } });
      fireEvent.change(screen.getByLabelText('পিরিয়ড'), { target: { value: 'period-3' } });
      await waitFor(() =>
        expect((screen.getByLabelText('শিক্ষক') as HTMLSelectElement).value).toBe('1'),
      );

      fireEvent.click(screen.getByText('সংরক্ষণ করুন'));
      await waitFor(() =>
        expect(timetableService.createAssignment).toHaveBeenCalledWith(
          expect.objectContaining({
            subject_id: 'subject-3',
            teacher_membership_id: 1,
            period_id: 'period-3',
            weekday: 0,
          }),
        ),
      );
    });
  });

  describe('SubjectsWorkflow', () => {
    const classRow = {
      id: 'class-1',
      institution_id: 1,
      name: '১০ম শ্রেণি (ক শাখা)',
      academic_year: 'year-1',
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
    };
    const linkRow = {
      id: 'cs-1',
      institution_id: 1,
      class_id: 'class-1',
      class_name: '১০ম শ্রেণি (ক শাখা)',
      academic_year_id: 'year-1',
      subject_id: 'subject-1',
      subject_name: 'ইসলাম ও নৈতিক শিক্ষা',
      subject_code: 'ISL',
      is_active: true,
      deactivated_at: null,
      teachers: [
        {
          id: 'cst-1',
          teacher_membership_id: 1,
          teacher_name: 'মাওলানা রফিকুল ইসলাম',
          teacher_phone: '+8801711100001',
          role: 'TEACHER',
          is_active: true,
          deactivated_at: null,
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };

    it('renders class-grouped subjects with eligible teachers', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValueOnce({
        count: 1,
        results: [linkRow],
      });

      renderWithProviders(<SubjectsWorkflow />);

      expect(await screen.findByText('ইসলাম ও নৈতিক শিক্ষা')).toBeInTheDocument();
      expect(screen.getAllByText('১০ম শ্রেণি (ক শাখা)').length).toBeGreaterThan(0);
      expect(screen.getByText('মাওলানা রফিকুল ইসলাম')).toBeInTheDocument();
      expect(screen.getAllByText('সক্রিয়').length).toBeGreaterThan(0);
    });

    it('requires a class before a subject can be created', async () => {
      vi.mocked(academicService.getClasses).mockResolvedValueOnce([]);
      vi.mocked(classSubjectService.list).mockResolvedValueOnce({ count: 0, results: [] });

      renderWithProviders(<SubjectsWorkflow />);

      expect(await screen.findByText('প্রথমে শ্রেণি তৈরি করুন')).toBeInTheDocument();
      expect(screen.getByText('নতুন বিষয়').closest('button')).toBeDisabled();
    });

    it('links an existing catalogue subject to the selected class', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValue({ count: 0, results: [] });
      vi.mocked(teacherService.getSubjects).mockResolvedValueOnce({
        count: 1,
        results: [
          {
            id: 'subject-1',
            institution_id: 1,
            name: 'গণিত',
            code: 'MATH',
            is_active: true,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
      });
      vi.mocked(classSubjectService.create).mockResolvedValueOnce(linkRow);

      renderWithProviders(<SubjectsWorkflow />);

      fireEvent.click(await screen.findByText('নতুন বিষয়'));
      fireEvent.change(await screen.findByLabelText(/^বিষয়/), {
        target: { value: 'subject-1' },
      });
      fireEvent.click(screen.getByText('সংযুক্ত করুন'));

      await waitFor(() =>
        expect(classSubjectService.create).toHaveBeenCalledWith({
          class_id: 'class-1',
          subject_id: 'subject-1',
        }),
      );
      expect(await screen.findByText('শ্রেণির সাথে বিষয়টি সংযুক্ত হয়েছে।')).toBeInTheDocument();
    });

    it('shows the concrete duplicate-link message instead of a raw 409 status', async () => {
      const { ApiError } = await import('@/lib/api/errors');
      vi.mocked(classSubjectService.list).mockResolvedValue({ count: 0, results: [] });
      vi.mocked(teacherService.getSubjects).mockResolvedValueOnce({
        count: 1,
        results: [
          {
            id: 'subject-1',
            institution_id: 1,
            name: 'গণিত',
            code: 'MATH',
            is_active: true,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
      });
      vi.mocked(classSubjectService.create).mockRejectedValueOnce(
        new ApiError({
          status: 409,
          code: 'CONFLICT',
          message: 'Request failed with status 409',
          details: {
            subject_id: ['This subject is already linked to the selected class.'],
          },
        }),
      );

      renderWithProviders(<SubjectsWorkflow />);

      fireEvent.click(await screen.findByText('নতুন বিষয়'));
      fireEvent.change(await screen.findByLabelText(/^বিষয়/), {
        target: { value: 'subject-1' },
      });
      fireEvent.click(screen.getByText('সংযুক্ত করুন'));

      expect(
        await screen.findByText(
          /সংযুক্ত করা যায়নি: This subject is already linked to the selected class\./,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Request failed with status 409/)).not.toBeInTheDocument();
    });

    it('shows affected timetable entries instead of silently deactivating', async () => {
      const { ApiError } = await import('@/lib/api/errors');
      vi.mocked(classSubjectService.list).mockResolvedValue({
        count: 1,
        results: [linkRow],
      });
      vi.mocked(classSubjectService.deactivate).mockRejectedValueOnce(
        new ApiError({
          status: 409,
          code: 'CLASS_SUBJECT_IN_USE',
          message: 'This class-subject still has timetable entries.',
          details: {
            affected_entries: [
              {
                id: 'tt-1',
                class_name: '১০ম শ্রেণি (ক শাখা)',
                subject_id: 'subject-1',
                teacher_membership_id: 1,
                teacher_name: 'মাওলানা রফিকুল ইসলাম',
                weekday: 6,
                weekday_label: 'Sunday',
                period_name: 'Period 1',
                start_time: '08:00:00',
                end_time: '08:45:00',
                effective_from: null,
                effective_to: null,
              },
            ],
          } as unknown as Record<string, string[]>,
        }),
      );

      renderWithProviders(<SubjectsWorkflow />);

      fireEvent.click(await screen.findByText('নিষ্ক্রিয় করুন'));

      expect(await screen.findByText('রুটিন এন্ট্রি আগে সমাধান করুন')).toBeInTheDocument();
      expect(screen.getByText(/Sunday · Period 1/)).toBeInTheDocument();
      expect(screen.getByText(/কোনো এন্ট্রি স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়নি/)).toBeInTheDocument();
    });

    it('assigns multiple selected teachers to the same class subject', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValue({ count: 1, results: [linkRow] });
      vi.mocked(teacherService.getTeachers).mockResolvedValueOnce({
        count: 3,
        results: [
          {
            membership_id: 1,
            profile_id: 'teacher-profile-1',
            user_id: 11,
            name_bn: 'মাওলানা রফিকুল ইসলাম',
            name_en: 'Maulana Rafiqul Islam',
            phone_number: '+8801711100001',
            role: 'HEAD_TEACHER',
            designation: 'Assistant Head Teacher',
            employee_code: 'EMP-000',
            status: 'ACTIVE',
            joined_at: '2018-01-01T00:00:00Z',
            subjects: [],
          },
          {
            membership_id: 2,
            profile_id: 'teacher-profile-2',
            user_id: 12,
            name_bn: 'আহমেদ জিয়া',
            name_en: 'Ahmed Zia',
            phone_number: '+8801711100004',
            role: 'TEACHER',
            designation: 'Assistant Teacher (Physics)',
            employee_code: 'EMP-003',
            status: 'ACTIVE',
            joined_at: '2020-02-01T00:00:00Z',
            subjects: [],
          },
          {
            membership_id: 4,
            profile_id: 'teacher-profile-4',
            user_id: 14,
            name_bn: 'তাহমিনা আক্তার',
            name_en: 'Tahmina Akter',
            phone_number: '+8801711100007',
            role: 'TEACHER',
            designation: 'Assistant Teacher (Chemistry)',
            employee_code: 'EMP-005',
            status: 'ACTIVE',
            joined_at: '2021-03-01T00:00:00Z',
            subjects: [],
          },
        ],
      });
      vi.mocked(classSubjectService.assignTeacher).mockResolvedValue(linkRow.teachers[0]);

      renderWithProviders(<SubjectsWorkflow />);

      fireEvent.click(await screen.findByText('শিক্ষক যোগ করুন'));

      fireEvent.click(await screen.findByRole('checkbox', { name: /আহমেদ জিয়া/ }));
      fireEvent.click(screen.getByRole('checkbox', { name: /তাহমিনা আক্তার/ }));
      fireEvent.click(screen.getByRole('button', { name: 'যুক্ত করুন (2)' }));

      await waitFor(() => {
        expect(classSubjectService.assignTeacher).toHaveBeenCalledWith('cs-1', 2);
        expect(classSubjectService.assignTeacher).toHaveBeenCalledWith('cs-1', 4);
      });
      expect(await screen.findByText('2 জন শিক্ষক যুক্ত হয়েছে।')).toBeInTheDocument();
    });

    it('hides management controls from teachers', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValue({
        count: 1,
        results: [linkRow],
      });

      renderWithProviders(<SubjectsWorkflow />, { initialRole: 'TEACHER' });

      expect(await screen.findByText('ইসলাম ও নৈতিক শিক্ষা')).toBeInTheDocument();
      expect(screen.queryByText('নতুন বিষয়')).not.toBeInTheDocument();
      expect(screen.queryByText('শিক্ষক যোগ করুন')).not.toBeInTheDocument();
      expect(screen.queryByText('নিষ্ক্রিয় করুন')).not.toBeInTheDocument();
    });

    it('filters unassigned teachers in the assign teachers modal via search input', async () => {
      vi.mocked(classSubjectService.list).mockResolvedValue({
        count: 1,
        results: [linkRow],
      });
      vi.mocked(teacherService.getTeachers).mockResolvedValue({
        count: 2,
        results: [
          {
            profile_id: 'prof-2',
            membership_id: 2,
            user_id: 2,
            phone_number: '+8801711100002',
            name_bn: 'আহমেদ জিয়া',
            name_en: 'Ahmed Zia',
            role: 'TEACHER',
            designation: 'Assistant Teacher',
            employee_code: 'EMP-002',
            status: 'ACTIVE',
            joined_at: '2020-02-01T00:00:00Z',
            subjects: [],
          },
          {
            profile_id: 'prof-4',
            membership_id: 4,
            user_id: 4,
            phone_number: '+8801711100005',
            name_bn: 'তাহমিনা আক্তার',
            name_en: 'Tahmina Akter',
            role: 'TEACHER',
            designation: 'Lecturer',
            employee_code: 'EMP-005',
            status: 'ACTIVE',
            joined_at: '2021-03-01T00:00:00Z',
            subjects: [],
          },
        ],
      });

      renderWithProviders(<SubjectsWorkflow />);

      fireEvent.click(await screen.findByText('শিক্ষক যোগ করুন'));

      const searchInput = await screen.findByLabelText('শিক্ষক খুঁজুন');
      fireEvent.change(searchInput, { target: { value: 'তাহমিনা' } });

      expect(screen.getByRole('checkbox', { name: /তাহমিনা আক্তার/ })).toBeInTheDocument();
      expect(screen.queryByRole('checkbox', { name: /আহমেদ জিয়া/ })).not.toBeInTheDocument();
    });
  });

  describe('AcademicWorkflow (ADR D29)', () => {
    it('renders academic years and allows setting an active year per D29', async () => {
      renderWithProviders(<AcademicWorkflow />);

      expect(await screen.findByText('2026')).toBeInTheDocument();
      expect(screen.getByText('2025')).toBeInTheDocument();
      expect(screen.getByText('একক সক্রিয় শিক্ষাবর্ষ স্থাপত্য নীতি (ADR D29):')).toBeInTheDocument();

      const activateBtn = screen.getByText('এই বছরটি সক্রিয় করুন');
      fireEvent.click(activateBtn);

      expect(
        screen.getByText(/D29 নীতি অনুসারে "2025"-কে সক্রিয় শিক্ষাবর্ষ নির্ধারণ করা হয়েছে/),
      ).toBeInTheDocument();
    });

    it('archives an academic year and removes a holiday (OCE-80)', async () => {
      renderWithProviders(<AcademicWorkflow />);

      await screen.findByText('2026');
      const archiveYearBtn = screen.getByLabelText('2025 আর্কাইভ করুন');
      fireEvent.click(archiveYearBtn);

      expect(screen.getByText('শিক্ষাবর্ষ আর্কাইভ করা হয়েছে।')).toBeInTheDocument();

      fireEvent.click(screen.getByText('ছুটির তালিকা ও ক্যালেন্ডার'));
      const deleteHolidayBtn = screen.getByLabelText('আন্তর্জাতিক মাতৃভাষা দিবস মুছে ফেলুন');
      fireEvent.click(deleteHolidayBtn);

      expect(screen.getByText('ছুটি ক্যালেন্ডার থেকে অপসারণ করা হয়েছে।')).toBeInTheDocument();
    });

    it('switches to holiday calendar tab', async () => {
      renderWithProviders(<AcademicWorkflow />);

      await screen.findByText('2026');
      fireEvent.click(screen.getByText('ছুটির তালিকা ও ক্যালেন্ডার'));
      expect(await screen.findByText('আন্তর্জাতিক মাতৃভাষা দিবস')).toBeInTheDocument();
      expect(screen.getByText('পবিত্র ঈদুল ফিতর')).toBeInTheDocument();
    });
  });

  describe('AttendanceWorkflow', () => {
    it('renders roster, allows marking all present, and submitting attendance', async () => {
      vi.mocked(academicService.getEnrollments).mockResolvedValue([
        {
          id: 'enr-1',
          student: 11,
          student_name: 'আব্দুর রহমান',
          academic_year: 'year-1',
          class_grade: 'class-1',
          class_name: '১০ম শ্রেণি (ক শাখা)',
          roll_number: '01',
          status: 'ACTIVE',
          created_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'enr-2',
          student: 12,
          student_name: 'ফাতেমা আক্তার',
          academic_year: 'year-1',
          class_grade: 'class-1',
          class_name: '১০ম শ্রেণি (ক শাখা)',
          roll_number: '02',
          status: 'ACTIVE',
          created_at: '2026-01-01T00:00:00Z',
        },
      ]);
      renderWithProviders(<AttendanceWorkflow />);

      expect(await screen.findByText('আব্দুর রহমান')).toBeInTheDocument();
      expect(screen.getByText('দৈনিক উপস্থিতি স্ট্যাটাস')).toBeInTheDocument();

      fireEvent.click(screen.getByText('সকলকে উপস্থিত চিহ্নিত করুন'));
      fireEvent.click(screen.getByText('উপস্থিতি জমা দিন'));

      expect(screen.getByText('উপস্থিতি রেকর্ড নিশ্চিতকরণ')).toBeInTheDocument();
      fireEvent.click(screen.getByText('জমা দিন'));

      expect(await screen.findByText(/উপস্থিতি সফলভাবে সংরক্ষণ ও জমা হয়েছে/)).toBeInTheDocument();
    });

    it('preselects class, period and date supplied by a dashboard schedule link', async () => {
      renderWithProviders(
        <AttendanceWorkflow
          initialClassId="class-1"
          initialPeriodId="period-1"
          initialDate="2026-11-20"
        />,
      );

      await waitFor(() => {
        expect(screen.getByLabelText('উপস্থিতির তারিখ')).toHaveValue('2026-11-20');
        expect(screen.getByLabelText('শ্রেণি নির্বাচন')).toHaveValue('class-1');
        expect(screen.getByLabelText('পিরিয়ড নির্বাচন')).toHaveValue('period-1');
      });
    });

    it('shows saved attendance history for staff roles', async () => {
      vi.mocked(attendanceService.getRecords).mockResolvedValue({
        count: 1,
        results: [
          {
            id: 'rec-1',
            enrollment_id: 'enr-1',
            student_id: 11,
            student_name: 'আব্দুর রহমান',
            class_id: 'class-1',
            class_name: '১০ম শ্রেণি',
            attendance_date: '2026-11-20',
            period: 'period-1',
            period_name: 'Period 1',
            status: 'PRESENT',
            recorded_at: '2026-11-20T08:00:00Z',
            updated_at: '2026-11-20T08:00:00Z',
            correction_reason: '',
          },
        ],
      });

      renderWithProviders(<AttendanceWorkflow />);

      expect(await screen.findByText('সাম্প্রতিক উপস্থিতি ইতিহাস')).toBeInTheDocument();
      expect(screen.getByText(/2026-11-20 · ১০ম শ্রেণি · Period 1/)).toBeInTheDocument();
    });
  });

  describe('LeavesWorkflow', () => {
    it('renders pending leave applications and allows approval', async () => {
      renderWithProviders(<LeavesWorkflow />);

      expect(await screen.findByText('সাকিব হাসান')).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole('button', { name: /অনুমোদন দিন/ })[0]);
      const confirmButtons = screen.getAllByRole('button', { name: 'অনুমোদন দিন' });
      fireEvent.click(confirmButtons[confirmButtons.length - 1]);

      await waitFor(() => {
        expect(screen.getByText(/ছুটির আবেদন অনুমোদিত হয়েছে/)).toBeInTheDocument();
      });
    });
  });

  describe('ExamsWorkflow (setup only)', () => {
    it('renders the live exam setup list and draft badge', async () => {
      renderWithProviders(<ExamsWorkflow />);

      expect(await screen.findByText('অর্ধবার্ষিক গণিত পরীক্ষা')).toBeInTheDocument();
      expect(screen.getByText('DRAFT')).toBeInTheDocument();
      expect(
        screen.getByText(/নম্বর এন্ট্রি, অনুমোদন ও ফলাফল প্রকাশ OCE-42-এ যোগ হবে/),
      ).toBeInTheDocument();
    });

    it('opens the exam type configuration for leadership only', async () => {
      const teacherView = renderWithProviders(<ExamsWorkflow />, { initialRole: 'TEACHER' });
      await screen.findByText('অর্ধবার্ষিক গণিত পরীক্ষা');
      expect(teacherView.queryByRole('button', { name: 'পরীক্ষার ধরন' })).not.toBeInTheDocument();
      teacherView.unmount();

      const headView = renderWithProviders(<ExamsWorkflow />, { initialRole: 'HEAD_TEACHER' });
      await headView.findByText('অর্ধবার্ষিক গণিত পরীক্ষা');
      fireEvent.click(headView.getByRole('button', { name: 'পরীক্ষার ধরন' }));
      expect(headView.getByText('পরীক্ষার ধরন কনফিগারেশন')).toBeInTheDocument();
    });
  });

  describe('NotesWorkflow & DocumentsWorkflow', () => {
    it('downloads study material in NotesWorkflow', async () => {
      renderWithProviders(<NotesWorkflow />);

      expect(await screen.findByText(/পদার্থবিজ্ঞান ৪র্থ অধ্যায়/)).toBeInTheDocument();
      fireEvent.click(screen.getByText('ডাউনলোড'));

      await waitFor(() => {
        expect(screen.getByText(/হ্যান্ডআউট ডাউনলোড সফল হয়েছে/)).toBeInTheDocument();
      });
    });

    it('enforces D04 document deletion permissions (Staff cannot delete, Head Teacher can)', async () => {
      const staffView = renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'AUTHORIZED_STAFF',
      });

      await staffView.findByText('নথি আপলোড');
      expect(staffView.queryByLabelText('নথি মুছুন')).not.toBeInTheDocument();
      staffView.unmount();

      const htView = renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'HEAD_TEACHER',
      });

      const deleteButtons = await htView.findAllByLabelText('নথি মুছুন');
      expect(deleteButtons.length).toBeGreaterThan(0);
      fireEvent.click(deleteButtons[0]);

      expect(htView.getByText('শিক্ষার্থী নথি অপসারণ নিশ্চিতকরণ')).toBeInTheDocument();
    });

    it('shows the storage allowance in the documents header', async () => {
      vi.mocked(subscriptionService.getSnapshot).mockResolvedValueOnce({
        institution_id: 1,
        plan: null,
        entitlements: {},
        usage: {},
        storage: {
          used_bytes: 10 * 1024 * 1024,
          limit_bytes: 100 * 1024 * 1024,
          remaining_bytes: 90 * 1024 * 1024,
          unlimited: false,
          plan: null,
          source: 'FREE',
        },
        assignment: null,
      });

      renderWithProviders(<DocumentsWorkflow />, { locale: 'en' });

      expect(await screen.findByText('10.0 MB / 100.0 MB')).toBeInTheDocument();
    });
  });

  describe('ReportsWorkflow & SettingsWorkflow', () => {
    it('renders approved reports metrics and exports CSV', async () => {
      renderWithProviders(<ReportsWorkflow />);

      expect(await screen.findByText('মাসিক উপস্থিতি প্রবণতা')).toBeInTheDocument();
      expect(screen.getAllByText('নম্বর এন্ট্রি কভারেজ').length).toBeGreaterThan(0);
      expect(screen.getByText('মাসিক অভিভাবক উপস্থিতি রিপোর্ট')).toBeInTheDocument();
      expect(screen.queryByText(/গ্রেড/)).not.toBeInTheDocument();

      fireEvent.click(screen.getByText('CSV ডাউনলোড'));
      expect(screen.getByText(/মাসিক উপস্থিতি রিপোর্ট CSV ডাউনলোড হয়েছে/)).toBeInTheDocument();
    });

    it('renders institution settings and Release One Plan Matrix', () => {
      renderWithProviders(<SettingsWorkflow />);

      expect(screen.getByText('প্রাতিষ্ঠানিক পরিচিতি ও তথ্যাবলি')).toBeInTheDocument();
      expect(screen.getByText('স্বয়ংক্রিয় অভিভাবক এসএমএস কোটা')).toBeInTheDocument();

      fireEvent.click(screen.getByText('প্ল্যান ও এআই সুবিধা (D04)'));
      expect(screen.getByText('মাইলস্টোন পরিসীমা ও পরিধি নীতি (DEC-04):')).toBeInTheDocument();
    });

    it('shows real storage usage from the subscription snapshot', async () => {
      vi.mocked(subscriptionService.getSnapshot).mockResolvedValueOnce({
        institution_id: 1,
        plan: {
          code: 'STANDARD',
          name: 'School Standard',
          price_amount: '5000.00',
          currency_code: 'BDT',
          student_limit: 500,
          unlimited_students: false,
          storage_limit_bytes: 5 * 1024 * 1024 * 1024,
          unlimited_storage: false,
        },
        entitlements: {},
        usage: {},
        storage: {
          used_bytes: 1536 * 1024 * 1024,
          limit_bytes: 5 * 1024 * 1024 * 1024,
          remaining_bytes: (5 * 1024 - 1536) * 1024 * 1024,
          unlimited: false,
          plan: 'STANDARD',
          source: 'PLAN',
        },
        assignment: null,
      });

      renderWithProviders(<SettingsWorkflow />, { locale: 'en' });
      fireEvent.click(screen.getByText('Plan & AI Entitlements'));

      expect(await screen.findByText('1.5 GB')).toBeInTheDocument();
      expect(screen.getByText('STANDARD')).toBeInTheDocument();
      expect(screen.getByText(/Remaining: 3.5 GB/)).toBeInTheDocument();
    });
  });

  describe('FeaturesShowcase', () => {
    it('switches between feature tabs cleanly', () => {
      renderWithProviders(<FeaturesShowcase />);

      expect(screen.getByText('রিলিজ ওয়ান ফিচার স্ক্রিন ও ওয়ার্কফ্লো প্রদর্শনী')).toBeInTheDocument();

      fireEvent.click(screen.getByText('শিক্ষার্থী ডিরেক্টরি'));
      expect(screen.getByText('শিক্ষার্থী ভর্তি, তথ্যভুক্তি ও প্রোফাইল ব্যবস্থাপনা')).toBeInTheDocument();

      fireEvent.click(screen.getByText('পরীক্ষা ও ফলাফল'));
      expect(screen.getAllByText(/PERM-T009/).length).toBeGreaterThan(0);
    });
  });
});
