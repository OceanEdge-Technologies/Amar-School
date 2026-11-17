/**
 * Amar School Private Document & File Storage Service (M7.5 / OCE-82)
 *
 * Connects frontend notes and restricted student document workflows to the
 * Django private storage subsystem (M4.2 / OCE-72).
 *
 * Implements:
 * - Scoped listing with category filtering ('class_note', 'restricted_document', 'general')
 * - Multipart upload with client-side validation and backend magic-byte inspection
 * - Metadata retrieval and soft deletion (role-restricted)
 * - 15-minute expiring HMAC / presigned download URLs
 * - Zero exposure of raw server filesystem storage keys
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  FileCategoryType,
  FileUploadPayload,
  PresignedDownloadRecord,
  RequestOptions,
  StoredFileRecord,
} from './types';

export const documentService = {
  /**
   * List private files for the active institution with optional category filter.
   */
  async getFiles(
    institutionId: string | number,
    category?: FileCategoryType,
    options?: RequestOptions,
  ): Promise<StoredFileRecord[]> {
    const path = resolveEndpointPath(API_ENDPOINTS.FILES_LIST.path, {
      institutionId: String(institutionId),
    });

    const params: Record<string, string> = {};
    if (category) {
      params.category = category;
    }

    return apiClient.get<StoredFileRecord[]>(path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  /**
   * Retrieve metadata for a specific stored file.
   */
  async getFileDetail(
    institutionId: string | number,
    fileId: string,
    options?: RequestOptions,
  ): Promise<StoredFileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.FILES_DETAIL.path, {
      institutionId: String(institutionId),
      id: fileId,
    });

    return apiClient.get<StoredFileRecord>(path, options);
  },

  /**
   * Upload a private file using multipart/form-data.
   *
   * Enforces backend category constraints and magic-byte verification.
   */
  async uploadFile(
    institutionId: string | number,
    payload: FileUploadPayload,
    options?: RequestOptions,
  ): Promise<StoredFileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.FILES_UPLOAD.path, {
      institutionId: String(institutionId),
    });

    const formData = new FormData();
    const filename =
      payload.originalFilename ||
      (typeof File !== 'undefined' && payload.file instanceof File
        ? payload.file.name
        : 'uploaded_document');

    formData.append('file', payload.file, filename);

    if (payload.fileCategory) {
      formData.append('file_category', payload.fileCategory);
    }
    if (payload.description) {
      formData.append('description', payload.description);
    }

    return apiClient.post<StoredFileRecord>(path, formData, options);
  },

  /**
   * Soft-delete a private file record.
   *
   * Permission Invariant:
   * - Restricted student documents: ONLY Head Teacher can delete (PERM-T014).
   * - Class notes / General: Head Teacher, Coaching Director, or uploader.
   */
  async deleteFile(
    institutionId: string | number,
    fileId: string,
    options?: RequestOptions,
  ): Promise<void> {
    const path = resolveEndpointPath(API_ENDPOINTS.FILES_DELETE.path, {
      institutionId: String(institutionId),
      id: fileId,
    });

    return apiClient.delete<void>(path, options);
  },

  /**
   * Request a time-limited (15-min) presigned / HMAC-signed download URL.
   */
  async getPresignedDownloadUrl(
    institutionId: string | number,
    fileId: string,
    options?: RequestOptions,
  ): Promise<PresignedDownloadRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.FILES_DOWNLOAD.path, {
      institutionId: String(institutionId),
      id: fileId,
    });

    return apiClient.get<PresignedDownloadRecord>(path, options);
  },

  /**
   * Trigger direct browser download for an authorized file.
   */
  async triggerBrowserDownload(institutionId: string | number, fileId: string): Promise<string> {
    const downloadRecord = await this.getPresignedDownloadUrl(institutionId, fileId);

    if (typeof window !== 'undefined') {
      const link = document.createElement('a');
      link.href = downloadRecord.download_url;
      link.download = downloadRecord.original_filename;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    return downloadRecord.download_url;
  },
};
