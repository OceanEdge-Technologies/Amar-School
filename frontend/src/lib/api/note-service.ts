/**
 * Amar School Class Notes Service (M5.11 / OCE-47)
 * Connects the notes workspace to /api/v1/notes/ with tenant isolation,
 * multipart uploads, author-controlled edits and authorized downloads.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  CreateNotePayload,
  ListResponse,
  NoteRecord,
  PresignedDownloadRecord,
  RequestOptions,
  UpdateNotePayload,
} from './types';

export interface NoteListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  search?: string;
  class_id?: string;
  subject_id?: string;
  content_type?: string;
  limit?: number;
  offset?: number;
}

export const noteService = {
  async getNotes(
    params?: NoteListParams,
    options?: RequestOptions,
  ): Promise<ListResponse<NoteRecord>> {
    return apiClient.get<ListResponse<NoteRecord>>(API_ENDPOINTS.CLASS_NOTES.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async createNote(payload: CreateNotePayload, options?: RequestOptions): Promise<NoteRecord> {
    if (payload.file) {
      const formData = new FormData();
      formData.append('title', payload.title);
      formData.append('class_id', payload.class_id);
      formData.append('subject_id', payload.subject_id);
      formData.append('content_type', payload.content_type);
      if (payload.description) formData.append('description', payload.description);
      formData.append('file', payload.file, payload.file.name);
      return apiClient.post<NoteRecord>(API_ENDPOINTS.CLASS_NOTES.path, formData, options);
    }

    return apiClient.post<NoteRecord>(
      API_ENDPOINTS.CLASS_NOTES.path,
      {
        title: payload.title,
        class_id: payload.class_id,
        subject_id: payload.subject_id,
        content_type: payload.content_type,
        description: payload.description ?? '',
        text_content: payload.text_content ?? '',
      },
      options,
    );
  },

  async updateNote(
    id: string,
    payload: UpdateNotePayload,
    options?: RequestOptions,
  ): Promise<NoteRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.NOTE_DETAIL.path, { id });
    return apiClient.patch<NoteRecord>(path, payload, options);
  },

  async deleteNote(id: string, options?: RequestOptions): Promise<void> {
    const path = resolveEndpointPath(API_ENDPOINTS.NOTE_DETAIL.path, { id });
    return apiClient.delete<void>(path, options);
  },

  async getDownloadUrl(id: string, options?: RequestOptions): Promise<PresignedDownloadRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.NOTE_DOWNLOAD.path, { id });
    return apiClient.get<PresignedDownloadRecord>(path, options);
  },

  async triggerBrowserDownload(id: string): Promise<string> {
    const record = await this.getDownloadUrl(id);
    if (typeof window !== 'undefined') {
      const anchor = document.createElement('a');
      anchor.href = record.download_url;
      anchor.download = record.original_filename || 'note';
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    }
    return record.download_url;
  },
};
