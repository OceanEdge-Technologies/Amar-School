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
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { StoredFileRecord } from '@/lib/api/types';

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
      expect(
        screen.getByText(/সংরক্ষণাগার শুধুমাত্র সাধারণ বিদ্যালয় \(School\) কাঠামোর জন্য সংরক্ষিত/),
      ).toBeInTheDocument();
    });

    it('blocks unauthorized roles (Teacher) from restricted student archive', () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      expect(screen.getByText(/নথি সংরক্ষণাগারে প্রবেশাধিকার সংরক্ষিত/)).toBeInTheDocument();
      expect(
        screen.getByText(/অনুমতি শুধুমাত্র প্রধান শিক্ষক ও অনুমোদিত অফিস স্টাফদের রয়েছে/),
      ).toBeInTheDocument();
    });

    it('allows Authorized Staff to view, download, and upload, but disables/suppresses deletion (PERM-T012)', async () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'AUTHORIZED_STAFF',
        initialInstitutionType: 'SCHOOL',
      });

      // Can see upload button
      expect(screen.getByText('নথি আপলোড')).toBeInTheDocument();

      // Can see download buttons
      const downloadButtons = screen.getAllByLabelText('নথি ডাউনলোড');
      expect(downloadButtons.length).toBeGreaterThan(0);

      // Cannot see active delete button
      expect(screen.queryByLabelText('নথি মুছুন')).not.toBeInTheDocument();
    });

    it('allows Head Teacher to see delete button and triggers confirmation modal (PERM-T014)', async () => {
      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'HEAD_TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      const deleteButtons = screen.getAllByLabelText('নথি মুছুন');
      expect(deleteButtons.length).toBeGreaterThan(0);

      fireEvent.click(deleteButtons[0]);
      expect(screen.getByText('শিক্ষার্থী নথি অপসারণ নিশ্চিতকরণ')).toBeInTheDocument();
    });

    it('downloads document via documentService presigned URL', async () => {
      vi.spyOn(documentService, 'triggerBrowserDownload').mockResolvedValue(
        'http://localhost:8000/media/signed.pdf',
      );

      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'HEAD_TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      const downloadButtons = screen.getAllByLabelText('নথি ডাউনলোড');
      fireEvent.click(downloadButtons[0]);

      expect(screen.getByText(/নথি .* ডাউনলোড সফল হয়েছে/)).toBeInTheDocument();
    });

    it('submits multipart upload via documentService', async () => {
      const mockUploaded: StoredFileRecord = {
        id: 'new-uploaded-doc-uuid',
        original_filename: 'tc_rahim.pdf',
        file_category: 'restricted_document',
        detected_mime_type: 'application/pdf',
        size_bytes: 500000,
        description: 'আব্দুর রহমান (ST-2026-1001) • বিদ্যালয় ছাড়পত্র (টিসি)',
        created_at: '2026-11-17T11:00:00Z',
      };

      vi.spyOn(documentService, 'uploadFile').mockResolvedValue(mockUploaded);

      renderWithProviders(<DocumentsWorkflow />, {
        initialRole: 'HEAD_TEACHER',
        initialInstitutionType: 'SCHOOL',
      });

      fireEvent.click(screen.getByText('নথি আপলোড'));

      const submitButton = screen.getByText('সংরক্ষণ সম্পন্ন করুন');
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/নথি সফলভাবে আর্কাইভে সংরক্ষিত হয়েছে/)).toBeInTheDocument();
      });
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
