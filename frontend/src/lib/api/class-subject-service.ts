/**
 * Amar School Class-Subject Curriculum Service (D78 / OCE-148)
 * Links shared subjects to classes and assigns eligible teachers per class.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  ClassSubjectRecord,
  ClassSubjectTeacherRecord,
  ClassSubjectTimetableEntry,
  CreateClassSubjectPayload,
  ListResponse,
  RequestOptions,
} from './types';

export interface ClassSubjectListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  class_id?: string;
  subject_id?: string;
  is_active?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
}

export const classSubjectService = {
  async list(
    params?: ClassSubjectListParams,
    options?: RequestOptions,
  ): Promise<ListResponse<ClassSubjectRecord>> {
    return apiClient.get<ListResponse<ClassSubjectRecord>>(API_ENDPOINTS.CLASS_SUBJECTS.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async create(payload: CreateClassSubjectPayload): Promise<ClassSubjectRecord> {
    return apiClient.post<ClassSubjectRecord>(API_ENDPOINTS.CLASS_SUBJECTS.path, payload);
  },

  async update(id: string, payload: { is_active: boolean }): Promise<ClassSubjectRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.CLASS_SUBJECT_DETAIL.path, { id });
    return apiClient.patch<ClassSubjectRecord>(path, payload);
  },

  async deactivate(id: string): Promise<ClassSubjectRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.CLASS_SUBJECT_DEACTIVATE.path, { id });
    return apiClient.post<ClassSubjectRecord>(path, {});
  },

  async getTimetableEntries(
    id: string,
    teacherMembershipId?: number,
  ): Promise<ListResponse<ClassSubjectTimetableEntry>> {
    const path = resolveEndpointPath(API_ENDPOINTS.CLASS_SUBJECT_TIMETABLE_ENTRIES.path, { id });
    return apiClient.get<ListResponse<ClassSubjectTimetableEntry>>(path, {
      params: teacherMembershipId ? { teacher_membership_id: teacherMembershipId } : undefined,
    });
  },

  async assignTeacher(
    id: string,
    teacherMembershipId: number,
  ): Promise<ClassSubjectTeacherRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.CLASS_SUBJECT_TEACHERS.path, { id });
    return apiClient.post<ClassSubjectTeacherRecord>(path, {
      teacher_membership_id: teacherMembershipId,
    });
  },

  async unassignTeacher(
    id: string,
    teacherMembershipId: number,
  ): Promise<ClassSubjectTeacherRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.CLASS_SUBJECT_TEACHER_DETAIL.path, {
      id,
      membershipId: teacherMembershipId,
    });
    return apiClient.delete<ClassSubjectTeacherRecord>(path);
  },
};
