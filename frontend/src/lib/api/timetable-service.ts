/**
 * Amar School Timetable Service (M5.21 / OCE-57)
 * Weekly class schedules, teacher allocations and period assignments.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  CreateTimetableAssignmentPayload,
  ListResponse,
  RequestOptions,
  TimetableAssignmentRecord,
} from './types';

export interface TimetableListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  class_id?: string;
  teacher_membership_id?: number;
  period_id?: string;
  academic_year_id?: string;
  weekday?: number;
  subject_id?: string;
  limit?: number;
  offset?: number;
}

export const timetableService = {
  async getAssignments(
    params?: TimetableListParams,
    options?: RequestOptions,
  ): Promise<ListResponse<TimetableAssignmentRecord>> {
    return apiClient.get<ListResponse<TimetableAssignmentRecord>>(
      API_ENDPOINTS.TIMETABLE_SCHEDULE.path,
      { ...options, params: { ...params, ...options?.params } },
    );
  },

  async createAssignment(
    payload: CreateTimetableAssignmentPayload,
    options?: RequestOptions,
  ): Promise<TimetableAssignmentRecord> {
    return apiClient.post<TimetableAssignmentRecord>(
      API_ENDPOINTS.TIMETABLE_SCHEDULE.path,
      payload,
      options,
    );
  },

  async updateAssignment(
    id: string,
    payload: Partial<CreateTimetableAssignmentPayload>,
    options?: RequestOptions,
  ): Promise<TimetableAssignmentRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.TIMETABLE_DETAIL.path, { id });
    return apiClient.patch<TimetableAssignmentRecord>(path, payload, options);
  },

  async deleteAssignment(id: string, options?: RequestOptions): Promise<void> {
    const path = resolveEndpointPath(API_ENDPOINTS.TIMETABLE_DETAIL.path, { id });
    return apiClient.delete<void>(path, options);
  },
};
