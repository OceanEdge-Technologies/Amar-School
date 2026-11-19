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
import { academicService } from '@/lib/api/academic-service';
import { attendanceService } from '@/lib/api/attendance-service';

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
    it('enforces Head Teacher exam publication gate (PERM-T009)', () => {
      renderWithContext(<ExamsWorkflow />, 'HEAD_TEACHER');

      // Head Teacher can see "অনুমোদন ও প্রকাশ" button for exams in PENDING_APPROVAL status
      const publishButtons = screen.getAllByRole('button', { name: /অনুমোদন ও প্রকাশ/ });
      expect(publishButtons.length).toBeGreaterThan(0);

      // Click to publish
      fireEvent.click(publishButtons[0]);

      // Confirmation dialog opens
      expect(screen.getByText('চূড়ান্ত ফলাফল প্রকাশের অনুমোদন')).toBeInTheDocument();

      // Confirm publication
      const confirmButton = screen.getByRole('button', { name: 'প্রকাশ নিশ্চিত করুন' });
      fireEvent.click(confirmButton);

      // Status successfully transitions to PUBLISHED
      expect(screen.getByText(/ফলাফল সফলভাবে প্রকাশিত হয়েছে/)).toBeInTheDocument();
    });

    it('enforces single active academic year policy (ADR D29)', () => {
      renderWithContext(<AcademicWorkflow />, 'HEAD_TEACHER');

      // Find inactive year activate button
      const activateButtons = screen.getAllByRole('button', { name: /এই বছরটি সক্রিয় করুন/ });
      expect(activateButtons.length).toBeGreaterThan(0);

      fireEvent.click(activateButtons[0]);

      // Feedback message appears referencing D29 policy
      expect(
        screen.getByText(/D29 নীতি অনুসারে.*সক্রিয় শিক্ষাবর্ষ নির্ধারণ করা হয়েছে/),
      ).toBeInTheDocument();

      // Status indicator reflects active state
      expect(screen.getAllByText('সক্রিয় শিক্ষাবর্ষ').length).toBeGreaterThan(0);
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
    it('manages coaching batches with seat capacity tracking', () => {
      renderWithContext(<BatchesWorkflow />, 'COACHING_DIRECTOR');

      // Displays coaching batches
      expect(screen.getByText('উচ্চতর গণিত স্পেশাল ব্যাচ (সকাল)')).toBeInTheDocument();
      expect(screen.getAllByText(/আসন পূরণ অনুপাত/).length).toBeGreaterThan(0);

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
    it('reviews and approves leave applications', () => {
      renderWithContext(<LeavesWorkflow />, 'ASSISTANT_HEAD_TEACHER');

      // Can see approve / reject buttons
      const approveButtons = screen.getAllByRole('button', { name: /অনুমোদন/ });
      expect(approveButtons.length).toBeGreaterThan(0);

      fireEvent.click(approveButtons[0]);
      expect(screen.getByText(/আবেদন অনুমোদিত হয়েছে/)).toBeInTheDocument();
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

    it('can enter exam marks but CANNOT publish results (enforces PERM-T009)', () => {
      renderWithContext(<ExamsWorkflow />, 'TEACHER');

      // Marks entry drawer can be opened
      const enterMarksButtons = screen.getAllByRole('button', { name: /নম্বর প্রদান/ });
      expect(enterMarksButtons.length).toBeGreaterThan(0);

      // Publish Results button is strictly hidden for Teachers
      const publishButtons = screen.queryAllByRole('button', { name: /অনুমোদন ও প্রকাশ/ });
      expect(publishButtons).toHaveLength(0);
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
