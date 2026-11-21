/**
 * Unit & Contract Tests for Amar School Notification, SMS, Audit & AI Service (M7.6 / OCE-83)
 * Validates in-app notification fetching, unread counters, read markers,
 * SMS log inspection/dispatch, tenant audit logging, and AI assistant preview tools.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { notificationService } from '@/lib/api/notification-service';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import {
  AiNoteAnalysisResponse,
  AiQuestionGenerationResponse,
  AuditLogRecord,
  InAppNotificationRecord,
  SmsRecord,
} from '@/lib/api/types';

describe('Notification, SMS, Audit & AI Service (OCE-83)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ============================================================================
  // In-App Notifications (M4.4)
  // ============================================================================

  describe('In-App Notifications', () => {
    it('fetches in-app notifications with optional category and tenant filters', async () => {
      const mockNotifications: InAppNotificationRecord[] = [
        {
          id: 'notif-uuid-1',
          recipient_id: 101,
          institution_id: 1,
          title: 'উপস্থিতি সতর্কতা',
          body: 'আজকের ৯ম শ্রেণির উপস্থিতি সম্পন্ন হয়েছে।',
          category: 'ATTENDANCE',
          priority: 'HIGH',
          is_read: false,
          created_at: '2026-11-17T09:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockNotifications);

      const result = await notificationService.getInAppNotifications({
        category: 'ATTENDANCE',
        institutionId: 1,
      });

      expect(getSpy).toHaveBeenCalledWith('/notifications/in-app/', {
        params: { category: 'ATTENDANCE', institution_id: 1 },
      });
      expect(result).toEqual(mockNotifications);
      expect(result[0].is_read).toBe(false);
    });

    it('fetches unread badge counter', async () => {
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ unread_count: 5 });

      const count = await notificationService.getUnreadCount(1);

      expect(getSpy).toHaveBeenCalledWith('/notifications/in-app/unread-count/', {
        params: { institution_id: 1 },
      });
      expect(count).toBe(5);
    });

    it('marks a single notification as read', async () => {
      const mockUpdated: InAppNotificationRecord = {
        id: 'notif-uuid-1',
        title: 'উপস্থিতি সতর্কতা',
        body: 'আজকের ৯ম শ্রেণির উপস্থিতি সম্পন্ন হয়েছে।',
        category: 'ATTENDANCE',
        priority: 'HIGH',
        is_read: true,
        read_at: '2026-11-17T09:05:00Z',
        created_at: '2026-11-17T09:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
        message: 'Notification marked as read.',
        notification: mockUpdated,
      });

      const result = await notificationService.markAsRead('notif-uuid-1');

      expect(postSpy).toHaveBeenCalledWith('/notifications/in-app/notif-uuid-1/read/');
      expect(result.is_read).toBe(true);
    });

    it('marks all in-app notifications as read for current institution', async () => {
      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
        message: 'Marked 4 notifications as read.',
        updated_count: 4,
      });

      const result = await notificationService.markAllAsRead(1);

      expect(postSpy).toHaveBeenCalledWith('/notifications/in-app/mark-all-read/', {
        institution_id: 1,
      });
      expect(result.updated_count).toBe(4);
    });
  });

  // ============================================================================
  // SMS Tracking & Outbox (M4.3)
  // ============================================================================

  describe('SMS Tracking & Dispatch', () => {
    it('fetches SMS dispatch logs for an institution with filters', async () => {
      const mockSmsLogs: SmsRecord[] = [
        {
          id: 'sms-uuid-1',
          recipient_phone: '+8801712345678',
          message_text: 'আপনার সন্তান আজ বিদ্যালয়ে উপস্থিত হয়নি।',
          purpose: 'ATTENDANCE',
          status: 'DELIVERED',
          created_at: '2026-11-17T08:30:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockSmsLogs);

      const result = await notificationService.getSmsLogs(1, {
        status: 'DELIVERED',
        purpose: 'ATTENDANCE',
      });

      expect(getSpy).toHaveBeenCalledWith('/institutions/1/sms/', {
        params: { status: 'DELIVERED', purpose: 'ATTENDANCE' },
      });
      expect(result).toEqual(mockSmsLogs);
    });

    it('dispatches a single outbound SMS message', async () => {
      const payload = {
        recipient_phone: '01712345678',
        content: 'জরুরি নোটিশ: আগামীকাল ক্লাস যথারীতি অনুষ্ঠিত হবে।',
        purpose: 'ANNOUNCEMENT',
      };

      const mockResponse: SmsRecord = {
        id: 'sms-uuid-2',
        recipient_phone: '01712345678',
        message_text: payload.content,
        purpose: 'ANNOUNCEMENT',
        status: 'QUEUED',
        created_at: '2026-11-17T09:15:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse);

      const result = await notificationService.sendSms(1, payload);

      expect(postSpy).toHaveBeenCalledWith('/institutions/1/sms/send/', {
        recipient_phone: '01712345678',
        message_text: payload.content,
        purpose: 'GENERAL_ANNOUNCEMENT',
        student_id: undefined,
      });
      expect(result.status).toBe('QUEUED');
      expect(result.recipient_phone).toBe('01712345678');
    });

    it('dispatches bulk outbound SMS messages', async () => {
      const payload = {
        recipient_phones: ['01712345678', '01812345679'],
        content: 'পবিত্র ঈদুল ফিতর উপলক্ষে প্রতিষ্ঠান বন্ধ থাকবে।',
        purpose: 'ANNOUNCEMENT',
      };

      const mockResponse = { total: 2, queued_count: 2 };
      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse);

      const result = await notificationService.sendBulkSms(1, payload);

      expect(postSpy).toHaveBeenCalledWith('/institutions/1/sms/send/', {
        recipient_phones: payload.recipient_phones,
        message_text: payload.content,
        purpose: 'GENERAL_ANNOUNCEMENT',
      });
      expect(result.queued_count).toBe(2);
    });
  });

  // ============================================================================
  // Audit Logs (M3.7, OCE-69)
  // ============================================================================

  describe('Audit Logs Trail', () => {
    it('queries tenant-scoped audit logs with filters', async () => {
      const mockAuditLogs: AuditLogRecord[] = [
        {
          id: 'audit-uuid-1',
          institution_id: 1,
          actor_label: 'প্রধান শিক্ষক',
          action_code: 'ACADEMIC_YEAR_ACTIVATE',
          entity_type: 'AcademicYear',
          entity_id: 'ay-2026-uuid',
          occurred_at: '2026-11-17T08:00:00Z',
          request_id: 'req_123',
          source: 'WEB_APP',
          ip_address: '103.145.12.8',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockAuditLogs);

      const result = await notificationService.getAuditLogs(1, {
        action_code: 'ACADEMIC_YEAR_ACTIVATE',
        limit: 50,
      });

      expect(getSpy).toHaveBeenCalledWith('/institutions/1/audit-logs/', {
        params: { action_code: 'ACADEMIC_YEAR_ACTIVATE', limit: 50 },
      });
      expect(result).toEqual(mockAuditLogs);
      expect(result[0].action_code).toBe('ACADEMIC_YEAR_ACTIVATE');
    });
  });

  // ============================================================================
  // AI Preview Tools (/api/v1/dev/ai/)
  // ============================================================================

  describe('AI Preview Tools (Development Environment)', () => {
    it('generates multiple-choice quiz questions using dev AI endpoint', async () => {
      const mockAiResponse: AiQuestionGenerationResponse = {
        success: true,
        topic: 'ভগ্নাংশ ও দশমিক',
        class_level: 'অষ্টম শ্রেণি',
        provider: 'Gemini-Flash-Mock',
        questions: [
          {
            id: 'q-1',
            question_text: '৩/৪ এবং ১/২ এর যোগফল কত?',
            options: ['৫/৪', '৪/৬', '৩/৮', '১'],
            correct_option_index: 0,
            explanation: '৩/৪ + ২/৪ = ৫/৪',
            difficulty: 'EASY',
          },
        ],
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockAiResponse);

      const result = await notificationService.generateAiQuestions({
        topic: 'ভগ্নাংশ ও দশমিক',
        class_level: 'অষ্টম শ্রেণি',
        count: 1,
      });

      expect(postSpy).toHaveBeenCalledWith('/dev/ai/', {
        action: 'generate_questions',
        topic: 'ভগ্নাংশ ও দশমিক',
        class_level: 'অষ্টম শ্রেণি',
        count: 1,
      });
      expect(result.success).toBe(true);
      expect(result.questions).toHaveLength(1);
      expect(result.questions[0].correct_option_index).toBe(0);
    });

    it('analyzes classroom note text and extracts key concepts', async () => {
      const mockAnalysis: AiNoteAnalysisResponse = {
        success: true,
        summary: 'বাংলাদেশের ষড়ঋতুর প্রাকৃতিক পরিবর্তন আলোচনা করা হয়েছে।',
        key_concepts: ['ষড়ঋতু', 'আবহাওয়া', 'ধান ও পাট চাষ'],
        suggested_questions: ['বর্ষাকালের গুরুত্ব কী?'],
        provider: 'Gemini-Flash-Mock',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockAnalysis);

      const result = await notificationService.analyzeNoteWithAi(
        'আজকের পাঠে আমরা বাংলাদেশের ষড়ঋতু ও তাদের আবহাওয়া পরিবর্তন নিয়ে আলোচনা করেছি।',
      );

      expect(postSpy).toHaveBeenCalledWith('/dev/ai/', {
        action: 'analyze_note',
        note_text: 'আজকের পাঠে আমরা বাংলাদেশের ষড়ঋতু ও তাদের আবহাওয়া পরিবর্তন নিয়ে আলোচনা করেছি।',
      });
      expect(result.success).toBe(true);
      expect(result.key_concepts).toContain('ষড়ঋতু');
    });

    it('propagates ApiError when AI preview endpoint is disabled or fails', async () => {
      const error = new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Development endpoints are disabled in production.',
      });
      vi.spyOn(apiClient, 'post').mockRejectedValue(error);

      await expect(
        notificationService.generateAiQuestions({ topic: 'ত্রিকোণমিতি' }),
      ).rejects.toThrow('Development endpoints are disabled in production.');
    });
  });
});
