/**
 * Unit & Contract Tests for Amar School Academic Service (M7.3 / OCE-80)
 * Validates academic year lifecycles (D29), class/batch structures (DEC-05),
 * institution holidays, student enrollments, promotions, and teacher memberships.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { academicService } from '@/lib/api/academic-service';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

describe('Academic & Enrollment Service (OCE-80)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Academic Years Lifecycle (D29 Single Active Year Policy)', () => {
    it('fetches academic years with optional active/status filters', async () => {
      const mockYears = [
        {
          id: 'ay-2026-uuid',
          institution_id: 101,
          name: '২০২৬ শিক্ষাবর্ষ',
          code: 'AY-2026',
          start_date: '2026-01-01',
          end_date: '2026-12-31',
          status: 'ACTIVE',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockYears);

      const result = await academicService.getAcademicYears({ is_active: true, status: 'ACTIVE' });

      expect(getSpy).toHaveBeenCalledWith('/academic-years/', {
        params: { is_active: true, status: 'ACTIVE' },
      });
      expect(result).toEqual(mockYears);
      expect(result[0].is_active).toBe(true);
    });

    it('creates a new academic year record', async () => {
      const payload = {
        name: '২০২৭ শিক্ষাবর্ষ',
        code: 'AY-2027',
        start_date: '2027-01-01',
        end_date: '2027-12-31',
        is_active: false,
        description: 'Upcoming 2027 academic session',
      };

      const mockResponse = {
        id: 'ay-2027-uuid',
        ...payload,
        status: 'PLANNING',
        created_at: '2026-11-16T12:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse);

      const result = await academicService.createAcademicYear(payload);

      expect(postSpy).toHaveBeenCalledWith('/academic-years/', payload);
      expect(result.id).toBe('ay-2027-uuid');
      expect(result.name).toBe('২০২৭ শিক্ষাবর্ষ');
    });

    it('activates academic year per D29 single active year policy', async () => {
      const mockActivated = {
        id: 'ay-target-uuid',
        name: '২০২৬ শিক্ষাবর্ষ',
        is_active: true,
        status: 'ACTIVE',
        created_at: '2026-01-01T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockActivated);

      const result = await academicService.activateAcademicYear('ay-target-uuid');

      expect(postSpy).toHaveBeenCalledWith('/academic-years/ay-target-uuid/activate/');
      expect(result.is_active).toBe(true);
      expect(result.status).toBe('ACTIVE');
    });

    it('archives academic year', async () => {
      const mockArchived = {
        id: 'ay-old-uuid',
        name: '২০২৫ শিক্ষাবর্ষ',
        is_active: false,
        status: 'ARCHIVED',
        created_at: '2025-01-01T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockArchived);

      const result = await academicService.archiveAcademicYear('ay-old-uuid');

      expect(postSpy).toHaveBeenCalledWith('/academic-years/ay-old-uuid/archive/');
      expect(result.is_active).toBe(false);
      expect(result.status).toBe('ARCHIVED');
    });
  });

  describe('Classes & Coaching Batches (DEC-05 Architectural Invariant)', () => {
    it('fetches school classes filtered by CLASS_GRADE', async () => {
      const mockClasses = [
        {
          id: 'cls-10-uuid',
          name: '১০ম শ্রেণি',
          code: 'CLS-10',
          class_type: 'CLASS_GRADE' as const,
          academic_year: 'ay-2026-uuid',
          academic_year_name: '২০২৬ শিক্ষাবর্ষ',
          is_active: true,
          capacity: 80,
          created_at: '2026-01-01T00:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockClasses);

      const result = await academicService.getClasses({ class_type: 'CLASS_GRADE' });

      expect(getSpy).toHaveBeenCalledWith('/classes/', {
        params: { class_type: 'CLASS_GRADE' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].class_type).toBe('CLASS_GRADE');
    });

    it('fetches coaching center batches filtered by COACHING_BATCH', async () => {
      const mockBatches = [
        {
          id: 'batch-01-uuid',
          name: 'উচ্চতর গণিত স্পেশাল ব্যাচ (সকাল)',
          code: 'BAT-HM-01',
          class_type: 'COACHING_BATCH' as const,
          academic_year: 'ay-2026-uuid',
          is_active: true,
          capacity: 35,
          created_at: '2026-01-01T00:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockBatches);

      const result = await academicService.getClasses({ class_type: 'COACHING_BATCH' });

      expect(getSpy).toHaveBeenCalledWith('/classes/', {
        params: { class_type: 'COACHING_BATCH' },
      });
      expect(result[0].class_type).toBe('COACHING_BATCH');
    });

    it('creates a class without section exposure per DEC-05', async () => {
      const payload = {
        name: '১০ম শ্রেণি',
        code: 'CLS-10',
        class_type: 'CLASS_GRADE' as const,
        academic_year: 'ay-2026-uuid',
        capacity: 80,
        sort_order: 10,
        is_active: true,
      };

      const mockCreated = {
        id: 'cls-created-uuid',
        ...payload,
        created_at: '2026-11-16T12:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockCreated);

      const result = await academicService.createClass(payload);

      expect(postSpy).toHaveBeenCalledWith('/classes/', payload);
      expect(result.id).toBe('cls-created-uuid');
      expect((result as unknown as Record<string, unknown>).sections).toBeUndefined();
    });

    it('archives a class or batch', async () => {
      const mockArchived = {
        id: 'cls-10-uuid',
        name: '১০ম শ্রেণি',
        is_active: false,
        created_at: '2026-01-01T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockArchived);

      const result = await academicService.archiveClass('cls-10-uuid');

      expect(postSpy).toHaveBeenCalledWith('/classes/cls-10-uuid/archive/');
      expect(result.is_active).toBe(false);
    });
  });

  describe('Holidays & Academic Calendar', () => {
    it('retrieves holidays for institution calendar', async () => {
      const mockHolidays = [
        {
          id: 'hol-01-uuid',
          name: 'আন্তর্জাতিক মাতৃভাষা দিবস',
          academic_year: 'ay-2026-uuid',
          start_date: '2026-02-21',
          end_date: '2026-02-21',
          holiday_type: 'NATIONAL',
          created_at: '2026-01-01T00:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockHolidays);

      const result = await academicService.getHolidays({ academic_year_id: 'ay-2026-uuid' });

      expect(getSpy).toHaveBeenCalledWith('/holidays/', {
        params: { academic_year_id: 'ay-2026-uuid' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('আন্তর্জাতিক মাতৃভাষা দিবস');
    });

    it('creates an institution holiday', async () => {
      const payload = {
        name: 'বাংলা নববর্ষ (পহেলা বৈশাখ)',
        academic_year: 'ay-2026-uuid',
        start_date: '2026-04-14',
        end_date: '2026-04-14',
        holiday_type: 'NATIONAL',
        description: 'পহেলা বৈশাখ উপলক্ষে ছুটি',
      };

      const mockResponse = {
        id: 'hol-02-uuid',
        ...payload,
        created_at: '2026-01-01T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse);

      const result = await academicService.createHoliday(payload);

      expect(postSpy).toHaveBeenCalledWith('/holidays/', payload);
      expect(result.id).toBe('hol-02-uuid');
    });

    it('deletes a holiday by id', async () => {
      const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({ detail: 'Deleted' });

      const result = await academicService.deleteHoliday('hol-01-uuid');

      expect(deleteSpy).toHaveBeenCalledWith('/holidays/hol-01-uuid/');
      expect(result.detail).toBe('Deleted');
    });
  });

  describe('Student Enrollments & Promotion Lifecycles', () => {
    it('retrieves student enrollments with filters', async () => {
      const mockEnrollments = [
        {
          id: 'enr-01-uuid',
          student: 42,
          student_name: 'আব্দুর রহমান',
          student_phone: '+8801711000042',
          academic_year: 'ay-2026-uuid',
          academic_year_name: '২০২৬ শিক্ষাবর্ষ',
          class_grade: 'cls-10-uuid',
          class_name: '১০ম শ্রেণি',
          roll_number: '1',
          status: 'ACTIVE' as const,
          created_at: '2026-01-10T00:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockEnrollments);

      const result = await academicService.getEnrollments({
        academic_year_id: 'ay-2026-uuid',
        status: 'ACTIVE',
      });

      expect(getSpy).toHaveBeenCalledWith('/enrollments/', {
        params: { academic_year_id: 'ay-2026-uuid', status: 'ACTIVE' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].student_name).toBe('আব্দুর রহমান');
    });

    it('enrolls a student into an academic class', async () => {
      const payload = {
        student: 42,
        academic_year: 'ay-2026-uuid',
        class_grade: 'cls-10-uuid',
        roll_number: '5',
        start_date: '2026-01-10',
        remarks: 'New admission',
      };

      const mockEnrollment = {
        id: 'enr-new-uuid',
        ...payload,
        status: 'ACTIVE' as const,
        created_at: '2026-01-10T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockEnrollment);

      const result = await academicService.enrollStudent(payload);

      expect(postSpy).toHaveBeenCalledWith('/enrollments/', payload);
      expect(result.id).toBe('enr-new-uuid');
    });

    it('promotes an individual student to target class and academic year', async () => {
      const payload = {
        target_academic_year_id: 'ay-2027-uuid',
        target_class_id: 'cls-10-uuid',
        new_roll_number: '3',
        effective_date: '2027-01-01',
        remarks: 'Promoted from Class 9',
      };

      const mockPromoted = {
        id: 'enr-promoted-uuid',
        student: 42,
        academic_year: 'ay-2027-uuid',
        class_grade: 'cls-10-uuid',
        roll_number: '3',
        status: 'ACTIVE' as const,
        previous_enrollment: 'enr-prev-uuid',
        created_at: '2027-01-01T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockPromoted);

      const result = await academicService.promoteStudent('enr-prev-uuid', payload);

      expect(postSpy).toHaveBeenCalledWith('/enrollments/enr-prev-uuid/promote/', payload);
      expect(result.id).toBe('enr-promoted-uuid');
      expect(result.previous_enrollment).toBe('enr-prev-uuid');
    });

    it('bulk promotes students across cohorts', async () => {
      const payload = {
        source_class_id: 'cls-09-uuid',
        source_academic_year_id: 'ay-2026-uuid',
        target_class_id: 'cls-10-uuid',
        target_academic_year_id: 'ay-2027-uuid',
        student_ids: [42, 43, 44],
        effective_date: '2027-01-01',
      };

      const mockBulkResponse = {
        promoted_count: 3,
        enrollments: [
          {
            id: 'enr-new-1',
            student: 42,
            academic_year: 'ay-2027-uuid',
            class_grade: 'cls-10-uuid',
            status: 'ACTIVE' as const,
            created_at: '2027-01-01T00:00:00Z',
          },
        ],
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockBulkResponse);

      const result = await academicService.bulkPromote(payload);

      expect(postSpy).toHaveBeenCalledWith('/enrollments/bulk-promote/', payload);
      expect(result.promoted_count).toBe(3);
    });

    it('marks an enrollment as withdrawn', async () => {
      const mockWithdrawn = {
        id: 'enr-01-uuid',
        status: 'WITHDRAWN' as const,
        created_at: '2026-01-10T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockWithdrawn);

      const result = await academicService.withdrawStudent('enr-01-uuid');

      expect(postSpy).toHaveBeenCalledWith('/enrollments/enr-01-uuid/withdraw/');
      expect(result.status).toBe('WITHDRAWN');
    });
  });

  describe('Faculty & Staff Memberships Integration', () => {
    it('retrieves faculty roster using verified institution memberships endpoint', async () => {
      const mockMemberships = [
        {
          id: 11,
          institution: 101,
          institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
          user: 5,
          user_name: 'আহমেদ জিয়া',
          user_phone: '+8801711000004',
          role: 'TEACHER',
          role_display: 'Teacher',
          status: 'ACTIVE' as const,
          status_display: 'Active',
          is_primary: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ];

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockMemberships);

      const result = await academicService.getTeachers(101);

      expect(getSpy).toHaveBeenCalledWith('/institutions/101/memberships/', {
        params: { role: 'TEACHER' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].user_name).toBe('আহমেদ জিয়া');
    });

    it('propagates ApiError on backend authorization or tenant failure', async () => {
      vi.spyOn(apiClient, 'get').mockRejectedValue(
        ApiError.forbidden('Tenant isolation boundary violated', 'PERMISSION_DENIED'),
      );

      await expect(academicService.getTeachers(999)).rejects.toThrow(
        'Tenant isolation boundary violated',
      );
    });
  });
});
