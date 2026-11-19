import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { UserRole } from '@/types/roles';
import { academicService } from '@/lib/api/academic-service';
import { attendanceService } from '@/lib/api/attendance-service';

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
    getRecords: vi.fn().mockResolvedValue({
      count: 1,
      results: [
        {
          id: 'att-1',
          enrollment_id: 'enr-1',
          student_id: 11,
          student_name: 'আব্দুর রহমান',
          class_id: 'class-1',
          class_name: '১০ম শ্রেণি (ক শাখা)',
          attendance_date: '2026-11-16',
          period: 'period-1',
          period_name: 'Period 1',
          status: 'PRESENT',
          recorded_at: '2026-11-16T08:10:00Z',
          updated_at: '2026-11-16T08:10:00Z',
          correction_reason: '',
        },
      ],
    }),
    bulkRecord: vi.fn().mockResolvedValue({ created: 2, updated: 0, unchanged: 0, rejected: 0 }),
    getSummary: vi.fn().mockResolvedValue({
      count: 1,
      from: null,
      to: null,
      results: [
        {
          enrollment_id: 'enr-1',
          student_id: 11,
          student_name: 'আব্দুর রহমান',
          class_name: '১০ম শ্রেণি (ক শাখা)',
          present: 4,
          absent: 1,
          approved_leave: 0,
          total: 5,
          attendance_percentage: 80,
        },
      ],
    }),
    createPeriod: vi.fn(),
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
    createExam: vi.fn().mockResolvedValue({
      id: 'exam-2',
      title: 'নতুন পরীক্ষা',
      exam_type_id: 'type-1',
      exam_type_name: 'অর্ধবার্ষিক',
      academic_year_id: 'year-1',
      academic_year_name: '2026',
      class_id: 'class-1',
      class_name: '১০ম শ্রেণি (ক শাখা)',
      subject_id: 'subject-1',
      subject_name: 'সাধারণ গণিত',
      exam_date: '2026-07-01',
      maximum_marks: '100.00',
      status: 'DRAFT',
      created_by_id: 11,
      created_by_name: 'শিক্ষক',
      published_at: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }),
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

vi.mock('@/lib/api/teacher-service', () => ({
  teacherService: {
    getSubjects: vi.fn().mockResolvedValue({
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
    }),
  },
}));

vi.mock('@/lib/api/academic-service', () => ({
  academicService: {
    getClasses: vi.fn().mockResolvedValue([
      {
        id: 'class-1',
        name: '১০ম শ্রেণি (ক শাখা)',
        academic_year: 'year-1',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
      },
    ]),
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
    ]),
    getEnrollments: vi.fn().mockResolvedValue([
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
    ]),
  },
}));

import { AttendanceWorkflow, LeavesWorkflow, ExamsWorkflow } from '@/components/features';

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

describe('OCE-81: Attendance, Leave, Exams, and Results Workflow Integration', () => {
  describe('AttendanceWorkflow', () => {
    it('renders the live roster with metric cards and approved-leave control', async () => {
      renderWithProviders(<AttendanceWorkflow />);

      expect(await screen.findByText('আব্দুর রহমান')).toBeInTheDocument();
      expect(screen.getByText('ফাতেমা আক্তার')).toBeInTheDocument();
      expect(screen.getByText('দৈনিক উপস্থিতি স্ট্যাটাস')).toBeInTheDocument();
      expect(screen.getAllByRole('radio', { name: 'অনুমোদিত ছুটি' }).length).toBeGreaterThan(0);
    });

    it('updates selected status when a teacher changes attendance', async () => {
      renderWithProviders(<AttendanceWorkflow />);

      const absentButtons = await screen.findAllByRole('radio', { name: 'অনুপস্থিত' });
      fireEvent.click(absentButtons[0]);
      expect(absentButtons[0]).toHaveAttribute('aria-checked', 'true');
    });

    it('marks all present, confirms, and submits through the bulk API', async () => {
      renderWithProviders(<AttendanceWorkflow />);

      await screen.findByText('আব্দুর রহমান');
      fireEvent.click(screen.getByText('সকলকে উপস্থিত চিহ্নিত করুন'));
      fireEvent.click(screen.getByText('উপস্থিতি জমা দিন'));

      expect(screen.getByText('উপস্থিতি রেকর্ড নিশ্চিতকরণ')).toBeInTheDocument();
      fireEvent.click(screen.getByText('জমা দিন'));

      await waitFor(() => {
        expect(screen.getByText(/উপস্থিতি সফলভাবে সংরক্ষণ ও জমা হয়েছে/)).toBeInTheDocument();
      });
      expect(attendanceService.bulkRecord).toHaveBeenCalled();
    });

    it('enforces view-only read mode for STUDENT role', async () => {
      renderWithProviders(<AttendanceWorkflow />, { initialRole: 'STUDENT' });

      expect(await screen.findByText('আমার উপস্থিতি রেকর্ড')).toBeInTheDocument();
      expect(screen.queryByText('সকলকে উপস্থিত চিহ্নিত করুন')).not.toBeInTheDocument();
      expect(screen.queryByText('উপস্থিতি জমা দিন')).not.toBeInTheDocument();
      expect(screen.queryAllByRole('radio')).toHaveLength(0);
    });
  });

  describe('LeavesWorkflow', () => {
    it('allows a class teacher to approve a student leave request', async () => {
      renderWithProviders(<LeavesWorkflow />, { initialRole: 'TEACHER' });

      expect(await screen.findByText('সাকিব হাসান')).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole('button', { name: /অনুমোদন দিন/ })[0]);
      expect(screen.getByText('ছুটি অনুমোদন')).toBeInTheDocument();
      const confirmButtons = screen.getAllByRole('button', { name: 'অনুমোদন দিন' });
      fireEvent.click(confirmButtons[confirmButtons.length - 1]);

      await waitFor(() => {
        expect(screen.getByText(/ছুটির আবেদন অনুমোদিত হয়েছে/)).toBeInTheDocument();
      });
    });

    it('hides teacher-leave approval from a non-leadership teacher', async () => {
      renderWithProviders(<LeavesWorkflow />, { initialRole: 'TEACHER' });
      await screen.findByText('মোঃ জহিরুল হক');

      // Only the student leave exposes an approval action to a teacher.
      expect(screen.getAllByRole('button', { name: /অনুমোদন দিন/ })).toHaveLength(1);
    });

    it('shows leadership approval for both student and teacher leave', async () => {
      renderWithProviders(<LeavesWorkflow />, { initialRole: 'HEAD_TEACHER' });
      await screen.findByText('মোঃ জহিরুল হক');
      expect(screen.getAllByRole('button', { name: /অনুমোদন দিন/ }).length).toBeGreaterThanOrEqual(
        2,
      );
    });

    it('opens the leave application form and preserves entered reason', async () => {
      renderWithProviders(<LeavesWorkflow />, { initialRole: 'TEACHER' });
      fireEvent.click(await screen.findByText('ছুটির আবেদন জমা দিন'));

      const reasonBox = screen.getByLabelText('ছুটির কারণ');
      fireEvent.change(reasonBox, { target: { value: 'পারিবারিক কারণ' } });

      expect(screen.getAllByText('ছুটির আবেদন জমা দিন').length).toBeGreaterThan(0);
      expect(reasonBox).toHaveValue('পারিবারিক কারণ');
    });
  });

  describe('ExamsWorkflow (Setup only)', () => {
    it('renders live exam setup data and draft state', async () => {
      renderWithProviders(<ExamsWorkflow />);

      expect(await screen.findByText('অর্ধবার্ষিক গণিত পরীক্ষা')).toBeInTheDocument();
      expect(screen.getByText('DRAFT')).toBeInTheDocument();
      expect(
        screen.getByText(/নম্বর এন্ট্রি, অনুমোদন ও ফলাফল প্রকাশ OCE-42-এ যোগ হবে/),
      ).toBeInTheDocument();
    });

    it('creates a new exam through the setup service', async () => {
      renderWithProviders(<ExamsWorkflow />);
      await screen.findByText('অর্ধবার্ষিক গণিত পরীক্ষা');

      fireEvent.click(screen.getByText('নতুন পরীক্ষা'));
      const titleInput = screen.getByLabelText('পরীক্ষার শিরোনাম');
      fireEvent.change(titleInput, { target: { value: 'নতুন পরীক্ষা' } });
      fireEvent.click(screen.getByText('সংরক্ষণ করুন'));

      await waitFor(() => {
        expect(screen.getByText(/নতুন পরীক্ষা সফলভাবে তৈরি হয়েছে/)).toBeInTheDocument();
      });
    });

    it('does not render marks entry or result publication in OCE-41', async () => {
      renderWithProviders(<ExamsWorkflow />);
      await screen.findByText('অর্ধবার্ষিক গণিত পরীক্ষা');

      expect(screen.queryByText(/নম্বর প্রদান/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /প্রকাশ/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/গ্রেড/)).not.toBeInTheDocument();
    });

    it('shows the results-coming-soon notice to students', () => {
      renderWithProviders(<ExamsWorkflow />, { initialRole: 'STUDENT' });
      expect(screen.getByText('আমার প্রকাশিত ফলাফল')).toBeInTheDocument();
      expect(screen.queryByText('নতুন পরীক্ষা')).not.toBeInTheDocument();
    });
  });
});
