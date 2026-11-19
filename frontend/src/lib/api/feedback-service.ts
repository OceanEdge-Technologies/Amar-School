/**
 * Amar School Teacher Feedback & Observation Service (M5.17 / OCE-53)
 * Student feedback, leadership moderation, class-quality observations.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  ClassQualityObservationRecord,
  CreateObservationPayload,
  CreateTeacherFeedbackPayload,
  FeedbackSummaryRow,
  ListResponse,
  RequestOptions,
  TeacherFeedbackRecord,
} from './types';

export const feedbackService = {
  async getFeedback(
    params?: { status?: string },
    options?: RequestOptions,
  ): Promise<ListResponse<TeacherFeedbackRecord>> {
    return apiClient.get<ListResponse<TeacherFeedbackRecord>>(API_ENDPOINTS.TEACHER_FEEDBACK.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async submitFeedback(
    payload: CreateTeacherFeedbackPayload,
    options?: RequestOptions,
  ): Promise<TeacherFeedbackRecord> {
    return apiClient.post<TeacherFeedbackRecord>(
      API_ENDPOINTS.TEACHER_FEEDBACK.path,
      payload,
      options,
    );
  },

  async moderateFeedback(
    id: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; comment?: string },
    options?: RequestOptions,
  ): Promise<TeacherFeedbackRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.FEEDBACK_MODERATE.path, { id });
    return apiClient.post<TeacherFeedbackRecord>(path, payload, options);
  },

  async getSummary(
    params?: { teacher_membership_id?: number; academic_year_id?: string },
    options?: RequestOptions,
  ): Promise<{ count: number; results: FeedbackSummaryRow[] }> {
    return apiClient.get(API_ENDPOINTS.FEEDBACK_SUMMARY.path, {
      ...options,
      params: { ...params, ...options?.params },
    });
  },

  async getObservations(
    params?: { teacher_membership_id?: number },
    options?: RequestOptions,
  ): Promise<ListResponse<ClassQualityObservationRecord>> {
    return apiClient.get<ListResponse<ClassQualityObservationRecord>>(
      API_ENDPOINTS.CLASS_OBSERVATIONS.path,
      { ...options, params: { ...params, ...options?.params } },
    );
  },

  async createObservation(
    payload: CreateObservationPayload,
    options?: RequestOptions,
  ): Promise<ClassQualityObservationRecord> {
    return apiClient.post<ClassQualityObservationRecord>(
      API_ENDPOINTS.CLASS_OBSERVATIONS.path,
      payload,
      options,
    );
  },

  async respondToObservation(
    id: string,
    response: string,
    options?: RequestOptions,
  ): Promise<ClassQualityObservationRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.OBSERVATION_RESPOND.path, { id });
    return apiClient.post<ClassQualityObservationRecord>(path, { response }, options);
  },
};
