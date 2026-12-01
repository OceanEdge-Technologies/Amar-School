/**
 * Amar School Attendance Service (M5.4 / OCE-40)
 * Period-wise attendance, corrections, institution periods and summaries.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  AttendanceBulkResult,
  AttendancePeriodRecord,
  AttendanceRecordItem,
  AttendanceSummaryResponse,
  BulkAttendancePayload,
  ListResponse,
  RequestOptions,
} from './types';

export interface AttendanceListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  date?: string;
  from?: string;
  to?: string;
  class_id?: string;
  period_id?: string;
  status?: string;
  student_id?: string | number;
  limit?: number;
  offset?: number;
}

export const attendanceService = {
  async getPeriods(
    params?: { is_active?: boolean },
    options?: RequestOptions,
  ): Promise<AttendancePeriodRecord[]> {
    return apiClient.get<AttendancePeriodRecord[]>(API_ENDPOINTS.ATTENDANCE_PERIODS.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async createPeriod(
    payload: {
      name: string;
      start_time: string;
      end_time: string;
      period_number?: number | null;
      is_active?: boolean;
    },
    options?: RequestOptions,
  ): Promise<AttendancePeriodRecord> {
    return apiClient.post<AttendancePeriodRecord>(
      API_ENDPOINTS.ATTENDANCE_PERIODS.path,
      payload,
      options,
    );
  },

  async updatePeriod(
    id: string,
    payload: {
      name?: string;
      start_time?: string;
      end_time?: string;
      period_number?: number | null;
      is_active?: boolean;
    },
    options?: RequestOptions,
  ): Promise<AttendancePeriodRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.ATTENDANCE_PERIOD_DETAIL.path, { id });
    return apiClient.patch<AttendancePeriodRecord>(path, payload, options);
  },

  async deletePeriod(id: string, options?: RequestOptions): Promise<void> {
    const path = resolveEndpointPath(API_ENDPOINTS.ATTENDANCE_PERIOD_DETAIL.path, { id });
    await apiClient.delete<void>(path, options);
  },

  async getRecords(
    params?: AttendanceListParams,
    options?: RequestOptions,
  ): Promise<ListResponse<AttendanceRecordItem>> {
    return apiClient.get<ListResponse<AttendanceRecordItem>>(API_ENDPOINTS.ATTENDANCE_ROSTER.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async getRecord(id: string, options?: RequestOptions): Promise<AttendanceRecordItem> {
    const path = resolveEndpointPath(API_ENDPOINTS.ATTENDANCE_DETAIL.path, { id });
    return apiClient.get<AttendanceRecordItem>(path, options);
  },

  async bulkRecord(
    payload: BulkAttendancePayload,
    options?: RequestOptions,
  ): Promise<AttendanceBulkResult> {
    return apiClient.post<AttendanceBulkResult>(
      API_ENDPOINTS.ATTENDANCE_BULK.path,
      payload,
      options,
    );
  },

  async correctRecord(
    id: string,
    payload: { status: string; correction_reason?: string },
    options?: RequestOptions,
  ): Promise<AttendanceRecordItem> {
    const path = resolveEndpointPath(API_ENDPOINTS.ATTENDANCE_DETAIL.path, { id });
    return apiClient.patch<AttendanceRecordItem>(path, payload, options);
  },

  async getSummary(
    params?: {
      class_id?: string;
      from?: string;
      to?: string;
    },
    options?: RequestOptions,
  ): Promise<AttendanceSummaryResponse> {
    return apiClient.get<AttendanceSummaryResponse>(API_ENDPOINTS.ATTENDANCE_SUMMARY.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async getStudentSummary(
    studentId: string,
    params?: { from?: string; to?: string },
    options?: RequestOptions,
  ): Promise<AttendanceSummaryResponse> {
    return apiClient.get<AttendanceSummaryResponse>(`/students/${studentId}/attendance-summary/`, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },
};
