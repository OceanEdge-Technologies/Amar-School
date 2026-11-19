/**
 * Amar School Reports Service (M5.13 / OCE-49)
 * Approved attendance, average percentage and marks-coverage reporting only.
 */

import { apiClient } from './client';
import { API_ENDPOINTS } from './endpoints';
import { MonthlyAttendanceReportResponse, ReportSummaryResponse, RequestOptions } from './types';

export interface ReportFilterParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  academic_year_id?: string;
  class_id?: string;
  from?: string;
  to?: string;
}

export const reportService = {
  async getSummary(
    params?: ReportFilterParams,
    options?: RequestOptions,
  ): Promise<ReportSummaryResponse> {
    return apiClient.get<ReportSummaryResponse>(API_ENDPOINTS.REPORTS_SUMMARY.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async getMonthlyAttendance(
    params: { month: string; class_id?: string },
    options?: RequestOptions,
  ): Promise<MonthlyAttendanceReportResponse> {
    return apiClient.get<MonthlyAttendanceReportResponse>(
      API_ENDPOINTS.MONTHLY_ATTENDANCE_REPORT.path,
      { ...options, params: { ...params, ...options?.params } },
    );
  },
};
