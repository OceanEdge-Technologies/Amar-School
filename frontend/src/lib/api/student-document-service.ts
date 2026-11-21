/**
 * Amar School Restricted Student Document Service (M5.12 / OCE-48)
 * Connects the documents workspace to /api/v1/documents/ using M4 private
 * storage, tenant isolation, and D04 role gates.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import { tokenStore } from './token-store';
import {
  CreateStudentDocumentPayload,
  ListResponse,
  PresignedDownloadRecord,
  RequestOptions,
  StudentDocumentRecord,
  UpdateStudentDocumentPayload,
} from './types';

export interface StudentDocumentListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  search?: string;
  student_id?: string;
  document_type?: string;
  limit?: number;
  offset?: number;
}

function apiBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || '/api/v1';
  return base.replace(/\/+$/, '');
}

export const studentDocumentService = {
  async getDocuments(
    params?: StudentDocumentListParams,
    options?: RequestOptions,
  ): Promise<ListResponse<StudentDocumentRecord>> {
    return apiClient.get<ListResponse<StudentDocumentRecord>>(
      API_ENDPOINTS.STUDENT_DOCUMENTS.path,
      { ...options, params: { ...params, ...options?.params } },
    );
  },

  /**
   * Multipart upload with real progress reporting.
   * apiClient intentionally stays fetch-based for JSON; uploads use XHR so the
   * UI can show determinate progress for large scans.
   */
  async createDocument(
    institutionId: string | number,
    payload: CreateStudentDocumentPayload,
    onProgress?: (percent: number) => void,
  ): Promise<StudentDocumentRecord> {
    const formData = new FormData();
    formData.append('student_id', payload.student_id);
    formData.append('document_type', payload.document_type);
    if (payload.description) formData.append('description', payload.description);
    formData.append('file', payload.file, payload.file.name);

    const token = tokenStore.getAccessToken();

    return new Promise<StudentDocumentRecord>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${apiBaseUrl()}${API_ENDPOINTS.STUDENT_DOCUMENTS.path}`);
      xhr.withCredentials = true;
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('X-Institution-ID', String(institutionId));
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading document.'));
      xhr.onload = () => {
        let body: unknown = null;
        try {
          body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          body = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(body as StudentDocumentRecord);
          return;
        }
        const errorBody = body as { detail?: string; error?: { message?: string } } | null;
        const message =
          errorBody?.detail ||
          errorBody?.error?.message ||
          `Document upload failed (${xhr.status}).`;
        reject(new Error(message));
      };

      xhr.send(formData);
    });
  },

  async updateDocument(
    id: string,
    payload: UpdateStudentDocumentPayload,
    options?: RequestOptions,
  ): Promise<StudentDocumentRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.STUDENT_DOCUMENT_DETAIL.path, { id });
    return apiClient.patch<StudentDocumentRecord>(path, payload, options);
  },

  async deleteDocument(id: string, options?: RequestOptions): Promise<void> {
    const path = resolveEndpointPath(API_ENDPOINTS.STUDENT_DOCUMENT_DETAIL.path, { id });
    return apiClient.delete<void>(path, options);
  },

  async getDownloadUrl(id: string, options?: RequestOptions): Promise<PresignedDownloadRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.STUDENT_DOCUMENT_DOWNLOAD.path, { id });
    return apiClient.get<PresignedDownloadRecord>(path, options);
  },

  async triggerBrowserDownload(id: string): Promise<string> {
    const record = await this.getDownloadUrl(id);
    if (typeof window !== 'undefined') {
      const anchor = document.createElement('a');
      anchor.href = record.download_url;
      anchor.download = record.original_filename || 'document';
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    }
    return record.download_url;
  },
};
