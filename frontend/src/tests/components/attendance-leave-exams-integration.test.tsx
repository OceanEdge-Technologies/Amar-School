import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { UserRole } from '@/types/roles';
import { academicService } from '@/lib/api/academic-service';
import { attendanceService } from '@/lib/api/attendance-service';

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
    it('allows Class Teacher to approve Student leave applications (D04 Section 6.1)', () => {
      renderWithProviders(<LeavesWorkflow />, { initialRole: 'TEACHER' });

      // Student leave application (la-02)
      expect(screen.getByText('সাকিব হাসান (রোল: ০১)')).toBeInTheDocument();

      // Find approve button for student leave
      const approveButtons = screen.getAllByText('অনুমোদন দিন');
      expect(approveButtons.length).toBeGreaterThan(0);
      fireEvent.click(approveButtons[0]);

      expect(screen.getByText(/ছুটির আবেদন অনুমোদিত হয়েছে/)).toBeInTheDocument();
    });

    it('prohibits non-Head-Teacher from approving Teacher leaves per D04 Section 6.2', () => {
      renderWithProviders(<LeavesWorkflow />, { initialRole: 'TEACHER' });

      // Teacher leave application by Md. Zahirul Huq (la-01)
      expect(screen.getByText('মোঃ জহিরুল হক')).toBeInTheDocument();

      // Teacher viewing teacher leave must see D04 restriction notice
      expect(
        screen.getAllByText('শুধুমাত্র প্রধান শিক্ষক শিক্ষকগণের ছুটি অনুমোদন করতে পারেন (D04)').length,
      ).toBeGreaterThan(0);
    });

    it('enforces Anti-Self-Approval (PERM-T008) when user views their own leave application', () => {
      // Logged in as Head Teacher Maulana Rafiqul Islam (usr-ht-01)
      renderWithProviders(<LeavesWorkflow />, { initialRole: 'HEAD_TEACHER' });

      // Maulana Rafiqul Islam's own leave application (la-06)
      expect(screen.getByText('মাওলানা রফিকুল ইসলাম')).toBeInTheDocument();

      // Anti-self-approval badge must be displayed
      expect(
        screen.getByText('নিজের ছুটির আবেদন নিজে অনুমোদন করা যাবে না (PERM-T008)'),
      ).toBeInTheDocument();
    });

    it('validates leave application form and preserves user inputs without silent loss', () => {
      renderWithProviders(<LeavesWorkflow />);

      const applyBtn = screen.getByText('ছুটির আবেদন জমা দিন');
      fireEvent.click(applyBtn);

      expect(screen.getByText('ছুটির আবেদনপত্র জমা দিন')).toBeInTheDocument();

      // Submit empty form to trigger validation errors
      const submitBtn = screen.getByText('আবেদন জমা দিন');
      fireEvent.click(submitBtn);

      expect(screen.getByText('আবেদনকারীর নাম আবশ্যক।')).toBeInTheDocument();
      expect(screen.getByText('ছুটির সুস্পষ্ট কারণ উল্লেখ করা আবশ্যক।')).toBeInTheDocument();

      // Type partial data
      const nameInput = screen.getByPlaceholderText('যেমন: সাকিব হাসান (রোল: ০১)');
      fireEvent.change(nameInput, { target: { value: 'আব্দুল করিম' } });

      // Click submit again with missing reason
      fireEvent.click(submitBtn);

      // Name must be preserved, not wiped!
      expect(nameInput).toHaveValue('আব্দুল করিম');
      expect(screen.getByText('ছুটির সুস্পষ্ট কারণ উল্লেখ করা আবশ্যক।')).toBeInTheDocument();
    });
  });

  describe('ExamsWorkflow & Results Publication', () => {
    it('calculates Bangladesh letter grade dynamically during marks entry', () => {
      renderWithProviders(<ExamsWorkflow />, { initialRole: 'TEACHER' });

      const marksButtons = screen.getAllByText('নম্বর প্রদান');
      fireEvent.click(marksButtons[0]);

      expect(screen.getByText(/প্রাপ্ত নম্বর ইনপুট দিন/)).toBeInTheDocument();

      // Change first student's marks to 45 (should be Grade C: 40-49%)
      const marksInputs = screen.getAllByRole('spinbutton');
      fireEvent.change(marksInputs[0], { target: { value: '45' } });

      expect(screen.getByText('C')).toBeInTheDocument();

      // Change marks to 95 (should be Grade A+: >=80%)
      fireEvent.change(marksInputs[0], { target: { value: '95' } });
      expect(screen.getAllByText('A+').length).toBeGreaterThan(0);
    });

    it('supports saving marks as draft before submitting for approval', () => {
      renderWithProviders(<ExamsWorkflow />, { initialRole: 'TEACHER' });

      const marksButtons = screen.getAllByText('নম্বর প্রদান');
      fireEvent.click(marksButtons[0]);

      const saveDraftBtn = screen.getByText('খসড়া সংরক্ষণ');
      fireEvent.click(saveDraftBtn);

      expect(
        screen.getByText('নম্বর খসড়া হিসেবে সংরক্ষিত হয়েছে। পরবর্তীতে পুনরায় সম্পাদনা করা যাবে।'),
      ).toBeInTheDocument();
    });

    it('enforces Head Teacher publication gate PERM-T009 (Teacher locked, Head Teacher active)', () => {
      // 1. Teacher view: locked with PERM-T009 badge
      const teacherView = renderWithProviders(<ExamsWorkflow />, { initialRole: 'TEACHER' });
      expect(teacherView.getByText('অনুমোদনের অপেক্ষায় (PERM-T009)')).toBeInTheDocument();
      expect(teacherView.queryByText('অনুমোদন ও প্রকাশ')).not.toBeInTheDocument();
      teacherView.unmount();

      // 2. Head Teacher view: active Approve & Publish button
      const htView = renderWithProviders(<ExamsWorkflow />, { initialRole: 'HEAD_TEACHER' });
      const publishBtn = htView.getByText('অনুমোদন ও প্রকাশ');
      expect(publishBtn).toBeInTheDocument();

      fireEvent.click(publishBtn);
      expect(htView.getByText('চূড়ান্ত ফলাফল প্রকাশের অনুমোদন')).toBeInTheDocument();

      const confirmBtn = htView.getByText('প্রকাশ নিশ্চিত করুন');
      fireEvent.click(confirmBtn);

      expect(htView.getByText(/ফলাফল সফলভাবে প্রকাশিত হয়েছে!/)).toBeInTheDocument();
    });

    it('enforces student visibility gate PERM-T010 (unpublished exams hidden, personal grade view)', () => {
      renderWithProviders(<ExamsWorkflow />, { initialRole: 'STUDENT' });

      // Student cannot create exams or enter marks
      expect(screen.queryByText('নতুন পরীক্ষা তৈরি')).not.toBeInTheDocument();
      expect(screen.queryByText('নম্বর প্রদান')).not.toBeInTheDocument();

      // Unpublished exams must NOT be visible to student (PERM-T010)
      expect(screen.queryByText('১ম সাময়িক পরীক্ষা ২০২৬ (পদার্থবিজ্ঞান)')).not.toBeInTheDocument();
      expect(screen.queryByText('মডেল টেস্ট পরীক্ষা ২০২৬ (উচ্চতর গণিত)')).not.toBeInTheDocument();

      // Published exam must be visible
      expect(screen.getByText('১ম সাময়িক পরীক্ষা ২০২৬ (গণিত)')).toBeInTheDocument();

      // Clicking View Grade opens individual result sheet (PERM-T001 / PERM-T010)
      const viewGradeBtn = screen.getByText('ফলাফল বিবরণী');
      fireEvent.click(viewGradeBtn);

      expect(screen.getByText(/ফলাফল বিবরণী: ১ম সাময়িক পরীক্ষা ২০২৬ \(গণিত\)/)).toBeInTheDocument();
      expect(screen.getByText('লেটার গ্রেড')).toBeInTheDocument();
      expect(
        screen.getByText(/এই ফলাফল প্রধান শিক্ষক কর্তৃক আনুষ্ঠানিকভাবে অনুমোদিত ও প্রকাশিত \(PERM-T009\)/),
      ).toBeInTheDocument();
    });

    it('validates new exam dialog and preserves input on error', () => {
      renderWithProviders(<ExamsWorkflow />, { initialRole: 'HEAD_TEACHER' });

      const createBtn = screen.getByText('নতুন পরীক্ষা তৈরি');
      fireEvent.click(createBtn);

      expect(screen.getByText('নতুন পরীক্ষা শিডিউল করুন')).toBeInTheDocument();

      // Submit without title
      const saveBtn = screen.getByText('পরীক্ষা সংরক্ষণ করুন');
      fireEvent.click(saveBtn);

      expect(screen.getByText('পরীক্ষার নাম আবশ্যক।')).toBeInTheDocument();

      // Type title and verify input is preserved
      const titleInput = screen.getByPlaceholderText('যেমন: ২য় সাময়িক পরীক্ষা ২০২৬ (পদার্থবিজ্ঞান)');
      fireEvent.change(titleInput, { target: { value: 'অর্ধবার্ষিক মূল্যায়ন ২০২৬' } });

      expect(titleInput).toHaveValue('অর্ধবার্ষিক মূল্যায়ন ২০২৬');
    });
  });
});
