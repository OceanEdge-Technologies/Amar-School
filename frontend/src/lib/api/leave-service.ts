/**
 * Amar School Leave Service (M5.10 / OCE-46)
 * Student/teacher leave submission, approval, rejection and withdrawal.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import { CreateLeavePayload, LeaveApplicationRecord, ListResponse, RequestOptions } from './types';

export interface LeaveListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  status?: string;
  applicant_type?: string;
  from?: string;
  to?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export const leaveService = {
  async getLeaveApplications(
    params?: LeaveListParams,
    options?: RequestOptions,
  ): Promise<ListResponse<LeaveApplicationRecord>> {
    return apiClient.get<ListResponse<LeaveApplicationRecord>>(
      API_ENDPOINTS.LEAVE_APPLICATIONS.path,
      { ...options, params: { ...params, ...options?.params } },
    );
  },

  async getLeaveApplication(id: string, options?: RequestOptions): Promise<LeaveApplicationRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.LEAVE_DETAIL.path, { id });
    return apiClient.get<LeaveApplicationRecord>(path, options);
  },

  async createLeave(
    payload: CreateLeavePayload,
    options?: RequestOptions,
  ): Promise<LeaveApplicationRecord> {
    return apiClient.post<LeaveApplicationRecord>(
      API_ENDPOINTS.LEAVE_APPLICATIONS.path,
      payload,
      options,
    );
  },

  async approveLeave(
    id: string,
    comment: string,
    options?: RequestOptions,
  ): Promise<LeaveApplicationRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.LEAVE_APPROVE.path, { id });
    return apiClient.post<LeaveApplicationRecord>(path, { comment }, options);
  },

  async rejectLeave(
    id: string,
    comment: string,
    options?: RequestOptions,
  ): Promise<LeaveApplicationRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.LEAVE_REJECT.path, { id });
    return apiClient.post<LeaveApplicationRecord>(path, { comment }, options);
  },

  async withdrawLeave(id: string, options?: RequestOptions): Promise<LeaveApplicationRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.LEAVE_WITHDRAW.path, { id });
    return apiClient.post<LeaveApplicationRecord>(path, {}, options);
  },
};
