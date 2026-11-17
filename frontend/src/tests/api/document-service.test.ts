/**
 * Unit & Contract Tests for Amar School Document & File Storage Service (M7.5 / OCE-82)
 *
 * Validates:
 * - Scoped file listing with category filtering ('class_note', 'restricted_document', 'general')
 * - Multipart upload with FormData construction and metadata attributes
 * - File detail retrieval and soft deletion
 * - Time-limited presigned / HMAC download URL generation
 * - Browser download triggering via DOM link
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { documentService } from '@/lib/api/document-service';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { PresignedDownloadRecord, StoredFileRecord } from '@/lib/api/types';

describe('Document & Private File Storage Service (OCE-82)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Listing Files', () => {
    it('fetches files scoped to institution without category', async () => {
      const mockFiles: StoredFileRecord[] = [
        {
          id: 'file-uuid-1',
          original_filename: 'physics_handout.pdf',
          file_category: 'class_note',
          detected_mime_type: 'application/pdf',
          size_bytes: 1048576,
          created_at: '2026-11-17T10:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockFiles);

      const result = await documentService.getFiles('inst-101');

      expect(getSpy).toHaveBeenCalledWith('/institutions/inst-101/files/', {
        params: {},
      });
      expect(result).toEqual(mockFiles);
    });

    it('fetches files filtered by class_note category', async () => {
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue([]);

      await documentService.getFiles('1', 'class_note');

      expect(getSpy).toHaveBeenCalledWith('/institutions/1/files/', {
        params: { category: 'class_note' },
      });
    });

    it('fetches files filtered by restricted_document category', async () => {
      const mockDocs: StoredFileRecord[] = [
        {
          id: 'doc-uuid-99',
          original_filename: 'birth_cert_rahim.pdf',
          file_category: 'restricted_document',
          detected_mime_type: 'application/pdf',
          size_bytes: 204800,
          description: 'আব্দুর রহমান • জন্ম সনদপত্র',
          created_at: '2026-11-17T10:30:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockDocs);

      const result = await documentService.getFiles('inst-school-1', 'restricted_document');

      expect(getSpy).toHaveBeenCalledWith('/institutions/inst-school-1/files/', {
        params: { category: 'restricted_document' },
      });
      expect(result[0].file_category).toBe('restricted_document');
    });
  });

  describe('File Detail & Metadata', () => {
    it('retrieves metadata for a specific stored file', async () => {
      const mockFile: StoredFileRecord = {
        id: 'file-uuid-detail',
        original_filename: 'math_handout.pdf',
        file_category: 'class_note',
        detected_mime_type: 'application/pdf',
        size_bytes: 512000,
        checksum_sha256: 'abc123sha256hash',
        description: 'উচ্চতর গণিত ৩য় অধ্যায়',
        uploaded_by_id: 42,
        uploaded_by_phone: '01711000004',
        created_at: '2026-11-17T11:00:00Z',
      };

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockFile);

      const result = await documentService.getFileDetail('inst-101', 'file-uuid-detail');

      expect(getSpy).toHaveBeenCalledWith(
        '/institutions/inst-101/files/file-uuid-detail/',
        undefined,
      );
      expect(result.original_filename).toBe('math_handout.pdf');
      expect(result.uploaded_by_id).toBe(42);
    });

    it('throws 404 when file does not exist', async () => {
      vi.spyOn(apiClient, 'get').mockRejectedValue(
        new ApiError({
          status: 404,
          code: 'NOT_FOUND',
          message: 'File not found.',
        }),
      );

      await expect(documentService.getFileDetail('inst-101', 'non-existent-uuid')).rejects.toThrow(
        'File not found.',
      );
    });
  });

  describe('Multipart File Upload', () => {
    it('constructs FormData with binary blob, category and description', async () => {
      const mockCreatedFile: StoredFileRecord = {
        id: 'newly-created-file-uuid',
        original_filename: 'lecture_note.pdf',
        file_category: 'class_note',
        detected_mime_type: 'application/pdf',
        size_bytes: 12345,
        created_at: '2026-11-17T11:15:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockCreatedFile);

      const dummyBlob = new Blob(['%PDF-1.4 dummy content'], { type: 'application/pdf' });
      const result = await documentService.uploadFile('inst-101', {
        file: dummyBlob,
        fileCategory: 'class_note',
        description: 'পদার্থবিজ্ঞান ১০ম শ্রেণি',
        originalFilename: 'lecture_note.pdf',
      });

      expect(postSpy).toHaveBeenCalled();
      const [path, formData] = postSpy.mock.calls[0] as [string, FormData];
      expect(path).toBe('/institutions/inst-101/files/upload/');
      expect(formData).toBeInstanceOf(FormData);
      expect(formData.get('file_category')).toBe('class_note');
      expect(formData.get('description')).toBe('পদার্থবিজ্ঞান ১০ম শ্রেণি');
      expect(result.id).toBe('newly-created-file-uuid');
    });

    it('propagates validation errors from backend', async () => {
      vi.spyOn(apiClient, 'post').mockRejectedValue(
        new ApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Executable and script formats are strictly prohibited.',
        }),
      );

      const dummyFile = new Blob(['echo bad'], { type: 'text/plain' });
      await expect(
        documentService.uploadFile('inst-101', {
          file: dummyFile,
          fileCategory: 'general',
          originalFilename: 'bad_script.sh',
        }),
      ).rejects.toThrow('Executable and script formats are strictly prohibited.');
    });
  });

  describe('File Deletion', () => {
    it('sends DELETE request for specified file ID', async () => {
      const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue(undefined);

      await documentService.deleteFile('inst-101', 'file-to-delete-uuid');

      expect(deleteSpy).toHaveBeenCalledWith(
        '/institutions/inst-101/files/file-to-delete-uuid/',
        undefined,
      );
    });

    it('rejects deletion with 403 when user lacks permission', async () => {
      vi.spyOn(apiClient, 'delete').mockRejectedValue(
        new ApiError({
          status: 403,
          code: 'PERMISSION_DENIED',
          message: 'Only the Head Teacher is permitted to delete restricted student documents.',
        }),
      );

      await expect(documentService.deleteFile('inst-101', 'restricted-file-uuid')).rejects.toThrow(
        'Only the Head Teacher is permitted to delete restricted student documents.',
      );
    });
  });

  describe('Download & Presigned URLs', () => {
    it('requests presigned download URL with expiry and HMAC token', async () => {
      const mockDownload: PresignedDownloadRecord = {
        file_id: 'file-uuid-dl',
        download_url:
          'http://localhost:8000/api/v1/media/private/institutions/1/doc.pdf?expires=1799999999&sig=hmacsig',
        expires_in: 900,
        expires_at: '2026-11-17T11:45:00Z',
        original_filename: 'doc.pdf',
        file_category: 'class_note',
        size_bytes: 4096,
      };

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockDownload);

      const result = await documentService.getPresignedDownloadUrl('inst-101', 'file-uuid-dl');

      expect(getSpy).toHaveBeenCalledWith(
        '/institutions/inst-101/files/file-uuid-dl/download/',
        undefined,
      );
      expect(result.download_url).toContain('sig=hmacsig');
      expect(result.expires_in).toBe(900);
    });

    it('triggers browser download and returns URL', async () => {
      const mockDownload: PresignedDownloadRecord = {
        file_id: 'file-uuid-dl2',
        download_url: 'https://cdn.amarschool.bd/private/doc.pdf?expires=1799999999',
        expires_in: 900,
        expires_at: '2026-11-17T11:45:00Z',
        original_filename: 'physics_ch3.pdf',
        file_category: 'class_note',
        size_bytes: 1024,
      };

      vi.spyOn(apiClient, 'get').mockResolvedValue(mockDownload);

      const url = await documentService.triggerBrowserDownload('inst-101', 'file-uuid-dl2');

      expect(url).toBe('https://cdn.amarschool.bd/private/doc.pdf?expires=1799999999');
    });
  });
});
