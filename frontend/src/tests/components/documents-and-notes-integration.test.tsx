/**
 * Focused Component Integration Tests for Documents & Notes Workflows (M7.5 / OCE-82)
 *
 * Validates:
 * - D04 Section 6.4 School-only restriction for student documents
 * - D04 Role permissions: Head Teacher deletion vs Authorized Staff view/upload only
 * - Live document/note loading and fallback behavior
 * - Multipart upload dispatches to documentService
 * - Presigned download invocation
 * - Soft-deletion flow with confirmation dialog
 */

import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DocumentsWorkflow } from '@/components/features/documents-workflow';
import { NotesWorkflow } from '@/components/features/notes-workflow';
import { documentService } from '@/lib/api/document-service';
import { noteService } from '@/lib/api/note-service';
import { studentDocumentService } from '@/lib/api/student-document-service';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { StoredFileRecord } from '@/lib/api/types';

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
          description: 'ডিজিটাল জন্ম নিবন্ধন',
          file: {
            id: 'file-doc-1',
            original_filename: 'birth_cert_digital.pdf',
            detected_mime_type: 'application/pdf',
            size_bytes: 500000,
          },
          uploaded_by_id: 11,
          uploaded_by_name: 'প্রধান শিক্ষক',
          created_at: '2026-11-17T11:00:00Z',
          updated_at: '2026-11-17T11:00:00Z',
        },
      ],
    }),
    createDocument: vi.fn().mockResolvedValue({
      id: 'new-uploaded-doc-uuid',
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
        id: 'file-new',
        original_filename: 'tc_rahim.pdf',
        detected_mime_type: 'application/pdf',
        size_bytes: 500000,
      },
      uploaded_by_id: 11,
      uploaded_by_name: 'প্রধান শিক্ষক',
      created_at: '2026-11-17T11:00:00Z',
      updated_at: '2026-11-17T11:00:00Z',
    }),
    deleteDocument: vi.fn().mockResolvedValue(undefined),
    triggerBrowserDownload: vi.fn().mockResolvedValue('http://localhost:8000/media/signed.pdf'),
  },
}));

vi.mock('@/lib/api/student-service', () => ({
  studentService: {
    getStudents: vi.fn().mockResolvedValue({
      count: 1,
      results: [
        {
          id: 'student-1',
          institution_id: 1,
          user_id: 1,
          student_id: 'ST-2026-1001',
          admission_number: '',
          name_bn: 'আব্দুর রহমান',
          name_en: 'Abdur Rahman',
          display_name: 'আব্দুর রহমান',
          phone_number: '',
          date_of_birth: null,
          gender: 'MALE',
          blood_group: 'UNKNOWN',
          emergency_contact: '',
          address: '',
          status: 'ACTIVE',
          is_archived: false,
          archived_at: null,
          archived_reason: '',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
    }),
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
          description: 'সংক্ষিপ্ত সারাংশ',
          content_type: 'PDF',
          text_content: '',
          class_id: 'class-1',
          class_name: '১০ম শ্রেণি',
          subject_id: 'subject-1',
          subject_name: 'পদার্থবিজ্ঞান',
          created_by_id: 11,
          created_by_name: 'আহমেদ জিয়া',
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
    createNote: vi.fn().mockResolvedValue({
      id: 'new-note-uuid',
      title: 'নিউটনের গতিসূত্র ও মহাকর্ষ',
      description: '',
      content_type: 'TEXT',
      text_content: 'প্রথম সূত্রের ব্যাখ্যা',
      class_id: 'class-1',
      class_name: '১০ম শ্রেণি',
      subject_id: 'subject-1',
      subject_name: 'পদার্থবিজ্ঞান',
      created_by_id: 11,
      created_by_name: 'শিক্ষক',
      file: null,
      visibility_status: 'PUBLISHED',
      can_edit: true,
      can_delete: true,
      created_at: '2026-11-15T10:00:00Z',
      updated_at: '2026-11-15T10:00:00Z',
    }),
    deleteNote: vi.fn().mockResolvedValue(undefined),
    triggerBrowserDownload: vi.fn().mockResolvedValue('http://localhost:8000/media/signed.pdf'),
  },
}));

vi.mock('@/lib/api/academic-service', () => ({
  academicService: {
    getClasses: vi
      .fn()
      .mockResolvedValue([
        { id: 'class-1', name: '১০ম শ্রেণি', academic_year: 'year-1', is_active: true },
      ]),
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
          name: 'পদার্থবিজ্ঞান',
          code: 'PHY',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
    }),
  },
}));

function renderWithProviders(
  ui: React.ReactElement,
  options: {
    initialRole?: UserRole;
    initialInstitutionType?: InstitutionType;
    locale?: 'bn' | 'en';
  } = {},
) {
  const {
    initialRole = 'HEAD_TEACHER',
    initialInstitutionType = 'SCHOOL',
    locale = 'bn',
  } = options;

  return render(
    <I18nProvider initialLocale={locale}>
      <SessionProvider initialRole={initialRole} initialInstitutionType={initialInstitutionType}>
        {ui}
      </SessionProvider>
    </I18nProvider>,
  );
}

describe('Documents & Notes Workflow Integration (OCE-82)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('DocumentsWorkflow (D04 Governance & API Integration)', () => {
    it('blocks access for Coaching Centers with D04 guidance notice', () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'COACHING_DIRECTOR',
        initialInstitutionType: 'COACHING_CENTER',
      });

      expect(screen.getByText(/কোচিং সেন্টার প্রোফাইলে এই ফিচারটি প্রযোজ্য নয়/)).toBeInTheDocument();
    });

    it('blocks unauthorized roles (Teacher) from restricted student archive', () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      expect(screen.getByText(/নথি সংরক্ষণাগারে প্রবেশাধিকার সংরক্ষিত/)).toBeInTheDocument();
    });

    it('allows Authorized Staff to view and download but suppresses deletion (PERM-T012)', async () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'AUTHORIZED_STAFF',
        initialInstitutionType: 'SCHOOL',
      });

      expect(await screen.findByText('নথি আপলোড')).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getAllByLabelText('নথি ডাউনলোড').length).toBeGreaterThan(0);
      });
      expect(screen.queryByLabelText('নথি মুছুন')).not.toBeInTheDocument();
    });

    it('allows Head Teacher to delete via confirmation modal (PERM-T014)', async () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'HEAD_TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      const deleteButtons = await screen.findAllByLabelText('নথি মুছুন');
      fireEvent.click(deleteButtons[0]);
      expect(screen.getByText('শিক্ষার্থী নথি অপসারণ নিশ্চিতকরণ')).toBeInTheDocument();
    });

    it('downloads a document via authorized document URL', async () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'HEAD_TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      const downloadButtons = await screen.findAllByLabelText('নথি ডাউনলোড');
      fireEvent.click(downloadButtons[0]);

      await waitFor(() => {
        expect(screen.getByText(/নথি ".*" ডাউনলোড সফল হয়েছে/)).toBeInTheDocument();
      });
      expect(studentDocumentService.triggerBrowserDownload).toHaveBeenCalledWith('doc-1');
    });

    it('uploads a restricted document through the document service', async () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'HEAD_TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      fireEvent.click(await screen.findByText('নথি আপলোড'));

      const fileInput = document.getElementById('doc-file-upload') as HTMLInputElement;
      const file = new File(['%PDF-1.4'], 'tc_rahim.pdf', { type: 'application/pdf' });
      fireEvent.change(fileInput, { target: { files: [file] } });

      fireEvent.click(screen.getByText('সংরক্ষণ সম্পন্ন করুন'));

      await waitFor(() => {
        expect(screen.getByText(/নথি সফলভাবে আর্কাইভে সংরক্ষিত হয়েছে/)).toBeInTheDocument();
      });
      expect(studentDocumentService.createDocument).toHaveBeenCalled();
    });
  });

  describe('NotesWorkflow (Class Notes & Handouts)', () => {
    it('renders live notes and allows teachers to upload study materials', async () => {
      renderWithProviders(<NotesWorkflow />, { initialRole: 'TEACHER' });

      expect(screen.getByText('নোট আপলোড')).toBeInTheDocument();
      expect(await screen.findByText(/পদার্থবিজ্ঞান ৪র্থ অধ্যায়/)).toBeInTheDocument();
    });

    it('downloads note via authorized note download URL', async () => {
      renderWithProviders(<NotesWorkflow />, { initialRole: 'TEACHER' });
      await screen.findByText(/পদার্থবিজ্ঞান ৪র্থ অধ্যায়/);

      fireEvent.click(screen.getByText('ডাউনলোড'));

      await waitFor(() => {
        expect(screen.getByText(/হ্যান্ডআউট ডাউনলোড সফল হয়েছে/)).toBeInTheDocument();
      });
      expect(noteService.triggerBrowserDownload).toHaveBeenCalledWith('note-1');
    });

    it('uploads a text note through noteService without fixture fallback', async () => {
      renderWithProviders(<NotesWorkflow />, { initialRole: 'TEACHER' });
      await screen.findByText(/পদার্থবিজ্ঞান ৪র্থ অধ্যায়/);

      fireEvent.click(screen.getByText('নোট আপলোড'));

      const titleInput = screen.getByPlaceholderText(/যেমন: জীববিজ্ঞান ৩য় অধ্যায়/);
      fireEvent.change(titleInput, { target: { value: 'নিউটনের গতিসূত্র ও মহাকর্ষ' } });

      const contentBox = screen.getByLabelText('নোটের বিষয়বস্তু *');
      fireEvent.change(contentBox, { target: { value: 'প্রথম সূত্রের ব্যাখ্যা' } });

      fireEvent.click(screen.getByText('আপলোড নিশ্চিত করুন'));

      await waitFor(() => {
        expect(
          screen.getByText(/পাঠ সহায়ক নোট "নিউটনের গতিসূত্র ও মহাকর্ষ" সফলভাবে আপলোড হয়েছে/),
        ).toBeInTheDocument();
      });
      expect(noteService.createNote).toHaveBeenCalled();
    });
  });
});
