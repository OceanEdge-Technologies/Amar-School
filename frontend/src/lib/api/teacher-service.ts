/**
 * Amar School Canonical Teacher Service (M5.3 / OCE-39)
 * Integrates directly with versioned teacher and subject APIs (/api/v1/teachers/*, /api/v1/subjects/*).
 * Preserves tenant isolation via X-Institution-ID and never fabricates teacher data.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  CreateSubjectPayload,
  CreateTeacherPayload,
  ListResponse,
  RequestOptions,
  SubjectRecord,
  TeacherDirectoryRecord,
  TeacherProfileRecord,
  UpdateSubjectPayload,
  UpdateTeacherPayload,
} from './types';

export interface TeacherListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  search?: string;
  role?: string;
  designation?: string;
  status?: string;
  subject?: string;
  limit?: number;
  offset?: number;
}

export interface SubjectListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  search?: string;
  is_active?: boolean;
}

export const teacherService = {
  /** List the institution staff directory (union of memberships and teacher profiles). */
  async getTeachers(params?: TeacherListParams): Promise<ListResponse<TeacherDirectoryRecord>> {
    return apiClient.get<ListResponse<TeacherDirectoryRecord>>(
      API_ENDPOINTS.TEACHERS_MANAGEMENT.path,
      { params },
    );
  },

  /** Create a teacher profile and its teaching membership. */
  async createTeacher(payload: CreateTeacherPayload): Promise<TeacherProfileRecord> {
    return apiClient.post<TeacherProfileRecord>(API_ENDPOINTS.TEACHERS_MANAGEMENT.path, payload);
  },

  /** Retrieve a single teacher profile by UUID. */
  async getTeacher(id: string): Promise<TeacherProfileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.TEACHER_DETAIL.path, { id });
    return apiClient.get<TeacherProfileRecord>(path);
  },

  /** Update mutable teacher profile fields only. */
  async updateTeacher(id: string, payload: UpdateTeacherPayload): Promise<TeacherProfileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.TEACHER_DETAIL.path, { id });
    return apiClient.patch<TeacherProfileRecord>(path, payload);
  },

  /** Deactivate a teaching membership (history preserved). */
  async deactivateTeacher(id: string): Promise<TeacherProfileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.TEACHER_DEACTIVATE.path, { id });
    return apiClient.post<TeacherProfileRecord>(path, {});
  },

  /** Reactivate a teaching membership. */
  async reactivateTeacher(id: string): Promise<TeacherProfileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.TEACHER_REACTIVATE.path, { id });
    return apiClient.post<TeacherProfileRecord>(path, {});
  },

  /** List a teacher's active subject specialisations. */
  async getTeacherSubjects(id: string): Promise<ListResponse<SubjectRecord>> {
    const path = resolveEndpointPath(API_ENDPOINTS.TEACHER_SUBJECTS.path, { id });
    return apiClient.get<ListResponse<SubjectRecord>>(path);
  },

  /** Assign a subject specialisation to a teacher. */
  async assignSubject(id: string, subjectId: string): Promise<SubjectRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.TEACHER_SUBJECTS.path, { id });
    return apiClient.post<SubjectRecord>(path, { subject_id: subjectId });
  },

  /** Soft unassign a subject from a teacher. */
  async unassignSubject(id: string, subjectId: string): Promise<{ message: string }> {
    const path = resolveEndpointPath(API_ENDPOINTS.TEACHER_SUBJECT_DETAIL.path, {
      id,
      subjectId,
    });
    return apiClient.delete<{ message: string }>(path);
  },

  /** List institution subjects. */
  async getSubjects(params?: SubjectListParams): Promise<ListResponse<SubjectRecord>> {
    return apiClient.get<ListResponse<SubjectRecord>>(API_ENDPOINTS.SUBJECTS_MANAGEMENT.path, {
      params,
    });
  },

  /** Create an institution subject. */
  async createSubject(payload: CreateSubjectPayload): Promise<SubjectRecord> {
    return apiClient.post<SubjectRecord>(API_ENDPOINTS.SUBJECTS_MANAGEMENT.path, payload);
  },

  /** Update an institution subject. */
  async updateSubject(id: string, payload: UpdateSubjectPayload): Promise<SubjectRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.SUBJECT_DETAIL.path, { id });
    return apiClient.patch<SubjectRecord>(path, payload);
  },

  /** Soft deactivate an institution subject. */
  async deactivateSubject(id: string): Promise<SubjectRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.SUBJECT_DEACTIVATE.path, { id });
    return apiClient.post<SubjectRecord>(path, {});
  },

  /**
   * Resolve subject names to catalogue records, creating missing subjects and
   * reactivating deactivated matches. Used by the Add Teacher flow so subject
   * specialisations always reference real catalogue rows.
   */
  async ensureSubjects(names: string[]): Promise<SubjectRecord[]> {
    const uniqueNames = Array.from(
      new Set(names.map((name) => name.trim()).filter((name) => name.length > 0)),
    );
    if (uniqueNames.length === 0) return [];

    const { results } = await this.getSubjects();
    const byName = new Map(results.map((subject) => [subject.name.trim().toLowerCase(), subject]));
    const resolved: SubjectRecord[] = [];

    for (const name of uniqueNames) {
      const key = name.toLowerCase();
      const existing = byName.get(key);

      if (existing && existing.is_active) {
        resolved.push(existing);
        continue;
      }

      if (existing) {
        const reactivated = await this.updateSubject(existing.id, { is_active: true });
        byName.set(key, reactivated);
        resolved.push(reactivated);
        continue;
      }

      const created = await this.createSubject({ name });
      byName.set(key, created);
      resolved.push(created);
    }

    return resolved;
  },
};

export const teacherImportService = {
  async preview(
    file: File,
    options?: RequestOptions,
  ): Promise<import('./types').TeacherImportPreview> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return apiClient.post(API_ENDPOINTS.TEACHER_IMPORT_PREVIEW.path, formData, options);
  },

  async commit(
    file: File,
    options?: RequestOptions,
  ): Promise<{ created: number; errors: import('./types').TeacherImportError[] }> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return apiClient.post(API_ENDPOINTS.TEACHER_IMPORT_COMMIT.path, formData, options);
  },
};
