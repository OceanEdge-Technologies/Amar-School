/**
 * Amar School Canonical Notification, SMS, Audit & AI Service (M7.6 / OCE-83)
 * Connects frontend to verified Django REST APIs for in-app notifications,
 * unread count badges, read markers, SMS delivery tracking/dispatch,
 * tenant-scoped audit logging, and development AI preview endpoints.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  AiNoteAnalysisResponse,
  AiQuestionGenerationResponse,
  AuditLogFilterParams,
  AuditLogRecord,
  GenerateQuestionsPayload,
  InAppNotificationRecord,
  SendBulkSmsPayload,
  SendSmsPayload,
  SmsRecord,
} from './types';

const SMS_PURPOSE_MAP: Record<string, string> = {
  ANNOUNCEMENT: 'GENERAL_ANNOUNCEMENT',
  GENERAL: 'GENERAL_ANNOUNCEMENT',
  ATTENDANCE: 'ATTENDANCE_ALERT',
  ATTENDANCE_ALERT: 'ATTENDANCE_ALERT',
  RESULT: 'RESULT_NOTICE',
  RESULT_NOTICE: 'RESULT_NOTICE',
  EMERGENCY: 'EMERGENCY',
  SYSTEM: 'SYSTEM',
  OTP: 'OTP',
};

function mapSmsPurpose(purpose?: string): string {
  if (!purpose) return 'GENERAL_ANNOUNCEMENT';
  return SMS_PURPOSE_MAP[purpose.toUpperCase()] || 'GENERAL_ANNOUNCEMENT';
}

export const notificationService = {
  // ============================================================================
  // In-App Notifications (M4.4)
  // ============================================================================

  /**
   * List in-app notifications for authenticated user (GET /api/v1/notifications/in-app/)
   */
  async getInAppNotifications(params?: {
    category?: string;
    institutionId?: number | string;
  }): Promise<InAppNotificationRecord[]> {
    const queryParams: Record<string, string | number> = {};
    if (params?.category) queryParams.category = params.category;
    if (params?.institutionId) queryParams.institution_id = params.institutionId;

    return apiClient.get<InAppNotificationRecord[]>(API_ENDPOINTS.NOTIFICATIONS_IN_APP.path, {
      params: queryParams,
    });
  },

  /**
   * Get unread notification badge counter (GET /api/v1/notifications/in-app/unread-count/)
   */
  async getUnreadCount(institutionId?: number | string): Promise<number> {
    const params = institutionId ? { institution_id: institutionId } : undefined;
    const res = await apiClient.get<{ unread_count: number }>(
      API_ENDPOINTS.NOTIFICATIONS_UNREAD_COUNT.path,
      { params },
    );
    return res.unread_count ?? 0;
  },

  /**
   * Mark a specific notification as read (POST /api/v1/notifications/in-app/:notificationId/read/)
   */
  async markAsRead(notificationId: string): Promise<InAppNotificationRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.NOTIFICATIONS_MARK_READ.path, {
      notificationId,
    });
    const res = await apiClient.post<{
      message: string;
      notification: InAppNotificationRecord;
    }>(path);
    return res.notification;
  },

  /**
   * Mark all unread notifications as read (POST /api/v1/notifications/in-app/mark-all-read/)
   */
  async markAllAsRead(institutionId?: number | string): Promise<{ updated_count: number }> {
    const body = institutionId ? { institution_id: institutionId } : {};
    return apiClient.post<{ message: string; updated_count: number }>(
      API_ENDPOINTS.NOTIFICATIONS_MARK_ALL_READ.path,
      body,
    );
  },

  // ============================================================================
  // SMS Tracking & Outbox Dispatch (M4.3)
  // ============================================================================

  /**
   * List SMS dispatch logs for an institution (GET /api/v1/institutions/:institutionId/sms/)
   */
  async getSmsLogs(
    institutionId: number | string,
    params?: {
      status?: string;
      purpose?: string;
      recipient_phone?: string;
      start_date?: string;
      end_date?: string;
    },
  ): Promise<SmsRecord[]> {
    const path = resolveEndpointPath(API_ENDPOINTS.SMS_LIST.path, { institutionId });
    return apiClient.get<SmsRecord[]>(path, { params });
  },

  /**
   * Send a single outbound SMS message (POST /api/v1/institutions/:institutionId/sms/send/)
   */
  async sendSms(institutionId: number | string, payload: SendSmsPayload): Promise<SmsRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.SMS_SEND.path, { institutionId });
    return apiClient.post<SmsRecord>(path, {
      recipient_phone: payload.recipient_phone,
      message_text: payload.content,
      purpose: mapSmsPurpose(payload.purpose),
      student_id: payload.student_id,
    });
  },

  /**
   * Dispatch bulk SMS messages to multiple recipients (POST /api/v1/institutions/:institutionId/sms/send/)
   */
  async sendBulkSms(
    institutionId: number | string,
    payload: SendBulkSmsPayload,
  ): Promise<{ total: number; queued_count: number }> {
    const path = resolveEndpointPath(API_ENDPOINTS.SMS_SEND.path, { institutionId });
    return apiClient.post<{ total: number; queued_count: number }>(path, {
      recipient_phones: payload.recipient_phones,
      message_text: payload.content,
      purpose: mapSmsPurpose(payload.purpose),
    });
  },

  // ============================================================================
  // Audit Logs (M3.7, OCE-69)
  // ============================================================================

  /**
   * Query append-only tenant audit log records (GET /api/v1/institutions/:institutionId/audit-logs/)
   */
  async getAuditLogs(
    institutionId: number | string,
    filters?: AuditLogFilterParams,
  ): Promise<AuditLogRecord[]> {
    const path = resolveEndpointPath(API_ENDPOINTS.AUDIT_LOGS.path, { institutionId });
    return apiClient.get<AuditLogRecord[]>(path, { params: filters });
  },

  // ============================================================================
  // AI Preview & Question Generation (M4 Shared Services / Dev Preview)
  // ============================================================================

  /**
   * Generate multiple-choice questions with the production AI endpoint
   * (POST /api/v1/ai/questions/). Server enforces Premium entitlement.
   */
  async generateAiQuestions(params: {
    topic: string;
    class_level?: string;
    count?: number;
    difficulty?: 'easy' | 'medium' | 'hard';
  }): Promise<AiQuestionGenerationResponse> {
    const payload: GenerateQuestionsPayload = {
      type: 'mcq',
      topic: params.topic,
      class_level: params.class_level,
      count: params.count ?? 3,
      difficulty: params.difficulty ?? 'medium',
    };
    return apiClient.post<AiQuestionGenerationResponse>(API_ENDPOINTS.AI_QUESTIONS.path, payload);
  },

  /**
   * Analyze teacher-authored lesson text (POST /api/v1/ai/notes/analyze/).
   * Server enforces Premium entitlement and prompt privacy checks.
   */
  async analyzeNoteWithAi(noteText: string, subject?: string): Promise<AiNoteAnalysisResponse> {
    return apiClient.post<AiNoteAnalysisResponse>(API_ENDPOINTS.AI_NOTE_ANALYSIS.path, {
      note_text: noteText,
      ...(subject ? { subject } : {}),
    });
  },
};
