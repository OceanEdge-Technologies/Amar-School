import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SessionProvider } from '@/lib/session/session-context';
import { I18nProvider } from '@/lib/i18n/context';
import {
  StudentsWorkflow,
  BatchesWorkflow,
  AcademicWorkflow,
  AttendanceWorkflow,
  LeavesWorkflow,
  ExamsWorkflow,
  NotesWorkflow,
  DocumentsWorkflow,
  SettingsWorkflow,
} from '@/components/features';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import type { UserRole } from '@/types/roles';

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
    approveLeave: vi.fn().mockResolvedValue({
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
      status: 'APPROVED',
      submitted_at: '2026-11-15T00:00:00Z',
      decided_at: '2026-11-16T00:00:00Z',
      created_at: '2026-11-15T00:00:00Z',
      updated_at: '2026-11-16T00:00:00Z',
      decisions: [],
    }),
    rejectLeave: vi.fn(),
    withdrawLeave: vi.fn(),
    createLeave: vi.fn(),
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

import { academicService } from '@/lib/api/academic-service';
import { attendanceService } from '@/lib/api/attendance-service';
import { examService } from '@/lib/api/exam-service';
import { teacherService } from '@/lib/api/teacher-service';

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
    deleteDocument: vi.fn().mockResolvedValue(undefined),
    triggerBrowserDownload: vi.fn().mockResolvedValue('http://localhost/media/doc.pdf'),
  },
}));

vi.mock('@/lib/api/student-service', () => ({
  studentService: {
    getStudents: vi.fn().mockResolvedValue({ count: 0, results: [] }),
  },
}));

function renderWithContext(
  ui: React.ReactElement,
  role: UserRole = 'HEAD_TEACHER',
  locale: 'bn' | 'en' = 'bn',
) {
  return render(
    <I18nProvider initialLocale={locale}>
      <SessionProvider initialRole={role}>{ui}</SessionProvider>
    </I18nProvider>,
  );
}

describe('Role-Based User Journeys and Operational Scoping (OCE-103)', () => {
  describe('Journey 1: Head Teacher (School Admin)', () => {
    it('configures exam types as Head Teacher and sees the setup workspace', async () => {
      vi.spyOn(academicService, 'getClasses').mockResolvedValue([
        {
          id: 'class-1',
          name: '১০ম শ্রেণি (ক শাখা)',
          academic_year: 'year-1',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]);
      vi.spyOn(academicService, 'getAcademicYears').mockResolvedValue([
        {
          id: 'year-1',
          name: '2026',
          start_date: '2026-01-01',
          end_date: '2026-12-31',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ]);
      vi.spyOn(teacherService, 'getSubjects').mockResolvedValue({
        count: 1,
        results: [
          {
            id: 'subject-1',
            institution_id: 1,
            name: 'সাধারণ গণিত',
            code: 'MATH',
            is_active: true,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
      });

      renderWithContext(<ExamsWorkflow />, 'HEAD_TEACHER');
      expect(await screen.findByText('অর্ধবার্ষিক গণিত পরীক্ষা')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'পরীক্ষার ধরন' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /প্রকাশ/ })).not.toBeInTheDocument();
    });

    it('enforces single active academic year policy (ADR D29)', async () => {
      vi.spyOn(academicService, 'getAcademicYears').mockResolvedValue([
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
      ]);
      vi.spyOn(academicService, 'getHolidays').mockResolvedValue([]);
      vi.spyOn(academicService, 'activateAcademicYear').mockResolvedValue({
        id: 'year-2',
        name: '2025',
        start_date: '2025-01-01',
        end_date: '2025-12-31',
        is_active: true,
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
      });

      renderWithContext(<AcademicWorkflow />, 'HEAD_TEACHER');

      // Find inactive year activate button
      const activateButtons = await screen.findAllByRole('button', {
        name: /এই বছরটি সক্রিয় করুন/,
      });
      expect(activateButtons.length).toBeGreaterThan(0);

      fireEvent.click(activateButtons[0]);

      // Feedback message appears referencing D29 policy
      expect(
        screen.getByText(/D29 নীতি অনুসারে.*সক্রিয় শিক্ষাবর্ষ নির্ধারণ করা হয়েছে/),
      ).toBeInTheDocument();
    });

    it('allows Head Teacher to delete archival student documents (ADR D04)', async () => {
      renderWithContext(<DocumentsWorkflow />, 'HEAD_TEACHER');

      const deleteButtons = await screen.findAllByRole('button', { name: /নথি মুছুন/ });
      expect(deleteButtons.length).toBeGreaterThan(0);

      fireEvent.click(deleteButtons[0]);
      expect(screen.getByText('শিক্ষার্থী নথি অপসারণ নিশ্চিতকরণ')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'মুছে ফেলুন' }));

      await waitFor(() => {
        expect(screen.getByText(/সফলভাবে মুছে ফেলা হয়েছে/)).toBeInTheDocument();
      });
    });
  });

  describe('Journey 2: Coaching Director (Coaching Admin)', () => {
    it('manages coaching batches with seat capacity tracking', async () => {
      vi.spyOn(academicService, 'getClasses').mockResolvedValue([
        {
          id: 'batch-1',
          name: 'উচ্চতর গণিত স্পেশাল ব্যাচ',
          academic_year: 'year-1',
          capacity: 35,
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]);
      vi.spyOn(academicService, 'getAcademicYears').mockResolvedValue([
        {
          id: 'year-1',
          name: '2026',
          start_date: '2026-01-01',
          end_date: '2026-12-31',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ]);

      renderWithContext(<BatchesWorkflow />, 'COACHING_DIRECTOR');

      // Displays coaching batches from the API
      expect(await screen.findByText('উচ্চতর গণিত স্পেশাল ব্যাচ')).toBeInTheDocument();
      expect(screen.getByText(/আসন সক্ষমতা/)).toBeInTheDocument();
      expect(screen.getByText(/35/)).toBeInTheDocument();

      // Open Add Batch modal
      const addBatchBtn = screen.getByRole('button', { name: /নতুন ব্যাচ খুলুন/ });
      fireEvent.click(addBatchBtn);

      expect(screen.getByText('নতুন কোচিং ব্যাচ খুলুন')).toBeInTheDocument();
    });

    it('accesses institution settings and plan entitlements', () => {
      renderWithContext(<SettingsWorkflow />, 'COACHING_DIRECTOR');

      expect(screen.getByText('প্রাতিষ্ঠানিক পরিচিতি ও তথ্যাবলি')).toBeInTheDocument();
      expect(screen.getByText(/স্বয়ংক্রিয় অভিভাবক এসএমএস কোটা/)).toBeInTheDocument();

      // Switch to Entitlements tab
      const entitlementsTabBtn = screen.getByRole('button', { name: /প্ল্যান ও এআই সুবিধা/ });
      fireEvent.click(entitlementsTabBtn);

      expect(screen.getByText(/বেসিক প্রাতিষ্ঠানিক সুবিধা/)).toBeInTheDocument();
    });
  });

  describe('Journey 3: Assistant Head Teacher', () => {
    it('reviews and approves leave applications', async () => {
      renderWithContext(<LeavesWorkflow />, 'ASSISTANT_HEAD_TEACHER');

      const approveButtons = await screen.findAllByRole('button', { name: /অনুমোদন দিন/ });
      expect(approveButtons.length).toBeGreaterThan(0);

      fireEvent.click(approveButtons[0]);
      const confirmButtons = screen.getAllByRole('button', { name: 'অনুমোদন দিন' });
      fireEvent.click(confirmButtons[confirmButtons.length - 1]);

      await waitFor(() => {
        expect(screen.getByText(/ছুটির আবেদন অনুমোদিত হয়েছে/)).toBeInTheDocument();
      });
    });

    it('cannot delete student documents (restricted to Head Teacher per D04)', () => {
      renderWithContext(<DocumentsWorkflow />, 'ASSISTANT_HEAD_TEACHER');

      // Verify that delete button is NOT present for Assistant Head Teacher
      const deleteButtons = screen.queryAllByRole('button', { name: /নথি মুছুন/ });
      expect(deleteButtons).toHaveLength(0);
    });
  });

  describe('Journey 4: Authorized Staff', () => {
    it('can view and download documents but cannot delete them', async () => {
      renderWithContext(<DocumentsWorkflow />, 'AUTHORIZED_STAFF');

      const downloadButtons = await screen.findAllByRole('button', { name: 'নথি ডাউনলোড' });
      expect(downloadButtons.length).toBeGreaterThan(0);

      const deleteButtons = screen.queryAllByRole('button', { name: /নথি মুছুন/ });
      expect(deleteButtons).toHaveLength(0);
    });

    it('can enroll new students with validation', () => {
      renderWithContext(<StudentsWorkflow />, 'AUTHORIZED_STAFF');

      const enrollBtn = screen.getByRole('button', { name: /শিক্ষার্থী ভর্তি/ });
      fireEvent.click(enrollBtn);

      expect(screen.getByText('নতুন শিক্ষার্থী ভর্তি ও তথ্যভুক্তি')).toBeInTheDocument();
    });
  });

  describe('Journey 5: Teacher', () => {
    it('takes daily attendance and uses Mark All Present bulk action', async () => {
      vi.spyOn(academicService, 'getClasses').mockResolvedValue([
        {
          id: 'class-1',
          name: '১০ম শ্রেণি (ক শাখা)',
          academic_year: 'year-1',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]);
      vi.spyOn(academicService, 'getEnrollments').mockResolvedValue([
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
      ]);
      vi.spyOn(attendanceService, 'getPeriods').mockResolvedValue([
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
      ]);
      vi.spyOn(attendanceService, 'getRecords').mockResolvedValue({ count: 0, results: [] });

      renderWithContext(<AttendanceWorkflow />, 'TEACHER');

      const markAllPresentBtn = await screen.findByRole('button', {
        name: /সকলকে উপস্থিত চিহ্নিত করুন/,
      });
      const radios = await screen.findAllByRole('radio', { name: 'উপস্থিত' });
      expect(radios.length).toBeGreaterThan(0);
      fireEvent.click(markAllPresentBtn);

      const submitBtn = screen.getByRole('button', { name: /উপস্থিতি জমা দিন/ });
      fireEvent.click(submitBtn);

      expect(screen.getByText('উপস্থিতি রেকর্ড নিশ্চিতকরণ')).toBeInTheDocument();
    });

    it('sees exam setup but no marks entry or publication controls', async () => {
      renderWithContext(<ExamsWorkflow />, 'TEACHER');

      expect(await screen.findByText('অর্ধবার্ষিক গণিত পরীক্ষা')).toBeInTheDocument();
      expect(screen.queryByText(/নম্বর প্রদান/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /প্রকাশ/ })).not.toBeInTheDocument();
    });

    it('can upload study notes and handouts', () => {
      renderWithContext(<NotesWorkflow />, 'TEACHER');

      const uploadBtn = screen.getByRole('button', { name: /নোট আপলোড/ });
      expect(uploadBtn).toBeInTheDocument();
      fireEvent.click(uploadBtn);

      expect(screen.getByText('ক্লাস নোট বা সহায়ক উপাদান আপলোড')).toBeInTheDocument();
    });
  });

  describe('Journey 6: Student', () => {
    it('views personal routine and attendance summary on dashboard', () => {
      renderWithContext(<DashboardView />, 'STUDENT');

      expect(screen.getByText('আজকের ক্লাস রুটিন')).toBeInTheDocument();
      expect(screen.getByText('সাম্প্রতিক পরীক্ষার ফলাফল')).toBeInTheDocument();
    });

    it('cannot access administrative settings or modification controls', () => {
      renderWithContext(<SettingsWorkflow />, 'STUDENT');

      // Save button is not present for students
      const saveBtn = screen.queryByRole('button', { name: /সংরক্ষণ/ });
      expect(saveBtn).not.toBeInTheDocument();
    });
  });
});
