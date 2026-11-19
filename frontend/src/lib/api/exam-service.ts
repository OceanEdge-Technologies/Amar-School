/**
 * Amar School Exam Setup Service (M5.5 / OCE-41)
 * Exam definitions, types and approval requirements. Marks/results are OCE-42.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  CreateExamPayload,
  CreateExamTypePayload,
  ExamSetupRecord,
  ExamTypeRecord,
  ListResponse,
  RequestOptions,
} from './types';

export interface ExamListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  search?: string;
  class_id?: string;
  subject_id?: string;
  exam_type_id?: string;
  academic_year_id?: string;
  status?: string;
  limit?: number;
  offset?: number;
}

export const examService = {
  async getExamTypes(
    params?: { is_active?: boolean },
    options?: RequestOptions,
  ): Promise<ExamTypeRecord[]> {
    return apiClient.get<ExamTypeRecord[]>(API_ENDPOINTS.EXAM_TYPES.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async createExamType(
    payload: CreateExamTypePayload,
    options?: RequestOptions,
  ): Promise<ExamTypeRecord> {
    return apiClient.post<ExamTypeRecord>(API_ENDPOINTS.EXAM_TYPES.path, payload, options);
  },

  async updateExamType(
    id: string,
    payload: Partial<CreateExamTypePayload>,
    options?: RequestOptions,
  ): Promise<ExamTypeRecord> {
    const path = resolveEndpointPath('/exam-types/:id/', { id });
    return apiClient.patch<ExamTypeRecord>(path, payload, options);
  },

  async getExams(
    params?: ExamListParams,
    options?: RequestOptions,
  ): Promise<ListResponse<ExamSetupRecord>> {
    return apiClient.get<ListResponse<ExamSetupRecord>>(API_ENDPOINTS.EXAMS_SETUP.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async createExam(payload: CreateExamPayload, options?: RequestOptions): Promise<ExamSetupRecord> {
    return apiClient.post<ExamSetupRecord>(API_ENDPOINTS.EXAMS_SETUP.path, payload, options);
  },

  async updateExam(
    id: string,
    payload: Partial<CreateExamPayload>,
    options?: RequestOptions,
  ): Promise<ExamSetupRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.EXAM_DETAIL.path, { id });
    return apiClient.patch<ExamSetupRecord>(path, payload, options);
  },
};
