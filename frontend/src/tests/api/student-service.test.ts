/**
 * Unit & Contract Tests for Amar School Student Service (M5.2 / OCE-38)
 * Validates student profile listing, search/filter params, demographic CRUD,
 * and safe archival while preserving historical enrollment records.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/lib/api/client';
import { studentService } from '@/lib/api/student-service';
import { CreateStudentPayload, StudentProfileRecord, UpdateStudentPayload } from '@/lib/api/types';

describe('Student Service (OCE-38 / M5.2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Student Listing & Filtering', () => {
    it('fetches student profiles with search, class, and archive parameters', async () => {
      const mockResponse = {
        count: 1,
        next: null,
        previous: null,
        results: [
          {
            id: 'stu-uuid-001',
            institution_id: 1,
            user_id: 5,
            student_id: 'STU-2026-0001',
            admission_number: 'ADM-2026-001',
            name_bn: 'তানভীর হাসান',
            name_en: 'Tanvir Hasan',
            display_name: 'তানভীর হাসান (Tanvir Hasan)',
            phone_number: '+8801711100005',
            date_of_birth: '2010-05-15',
            gender: 'MALE',
            blood_group: 'B+',
            emergency_contact: '+8801711100008',
            address: 'Dhanmondi, Dhaka',
            status: 'ACTIVE' as const,
            is_archived: false,
            archived_at: null,
            archived_reason: '',
            class_id: 'cls-uuid-001',
            class_name: 'Class 9',
            academic_year_id: 'ay-uuid-001',
            academic_year_name: '2026 Academic Year',
            roll_number: '01',
            primary_guardian_name: 'Abdul Hasan',
            primary_guardian_phone: '+8801711100008',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
      };

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockResponse);

      const params = {
        search: 'Tanvir',
        class_grade: 'cls-uuid-001',
        include_archived: false,
      };

      const result = await studentService.getStudents(params);

      expect(getSpy).toHaveBeenCalledWith('/students/', {
        params,
      });
      expect(result.count).toBe(1);
      expect(result.results[0].student_id).toBe('STU-2026-0001');
      expect(result.results[0].name_en).toBe('Tanvir Hasan');
    });

    it('retrieves single student profile by id or student_id code', async () => {
      const mockProfile: StudentProfileRecord = {
        id: 'stu-uuid-001',
        institution_id: 1,
        user_id: 5,
        student_id: 'STU-2026-0001',
        admission_number: 'ADM-2026-001',
        name_bn: 'তানভীর হাসান',
        name_en: 'Tanvir Hasan',
        display_name: 'তানভীর হাসান (Tanvir Hasan)',
        phone_number: '+8801711100005',
        date_of_birth: '2010-05-15',
        gender: 'MALE',
        blood_group: 'B+',
        emergency_contact: '+8801711100008',
        address: 'Dhanmondi, Dhaka',
        status: 'ACTIVE',
        is_archived: false,
        archived_at: null,
        archived_reason: '',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      };

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockProfile);

      const result = await studentService.getStudent('STU-2026-0001');

      expect(getSpy).toHaveBeenCalledWith('/students/STU-2026-0001/');
      expect(result.student_id).toBe('STU-2026-0001');
    });
  });

  describe('Student Creation & Mutation', () => {
    it('creates a new student profile with initial enrollment and guardian', async () => {
      const payload: CreateStudentPayload = {
        student_id: 'STU-2026-101',
        name_bn: 'সাদিয়া আক্তার',
        name_en: 'Sadia Akter',
        admission_number: 'ADM-101',
        phone_number: '+8801799887766',
        date_of_birth: '2010-08-20',
        gender: 'FEMALE',
        blood_group: 'O+',
        emergency_contact: '+8801799887700',
        address: 'Gulshan, Dhaka',
        class_grade_id: 'cls-9',
        roll_number: '02',
        guardian_name: 'Farid Akter',
        guardian_phone: '+8801799887700',
        guardian_relationship: 'FATHER',
      };

      const mockResponse: StudentProfileRecord = {
        id: 'stu-uuid-101',
        institution_id: 1,
        user_id: 6,
        student_id: payload.student_id,
        admission_number: payload.admission_number || '',
        name_bn: payload.name_bn || '',
        name_en: payload.name_en || '',
        display_name: 'সাদিয়া আক্তার (Sadia Akter)',
        phone_number: payload.phone_number || '',
        date_of_birth: payload.date_of_birth || null,
        gender: payload.gender || 'FEMALE',
        blood_group: payload.blood_group || 'O+',
        emergency_contact: payload.emergency_contact || '',
        address: payload.address || '',
        status: 'ACTIVE',
        is_archived: false,
        archived_at: null,
        archived_reason: '',
        class_name: 'Class 9',
        roll_number: '02',
        primary_guardian_name: 'Farid Akter',
        primary_guardian_phone: '+8801799887700',
        created_at: '2026-11-17T00:00:00Z',
        updated_at: '2026-11-17T00:00:00Z',
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse);

      const result = await studentService.createStudent(payload);

      expect(postSpy).toHaveBeenCalledWith('/students/', payload);
      expect(result.id).toBe('stu-uuid-101');
      expect(result.student_id).toBe('STU-2026-101');
      expect(result.primary_guardian_name).toBe('Farid Akter');
    });

    it('partially updates demographic fields of an existing student', async () => {
      const payload: UpdateStudentPayload = {
        name_en: 'Tanvir Hasan Updated',
        emergency_contact: '+8801799999999',
        address: 'Uttara, Dhaka',
      };

      const mockUpdated: StudentProfileRecord = {
        id: 'stu-uuid-001',
        institution_id: 1,
        user_id: 5,
        student_id: 'STU-2026-0001',
        admission_number: 'ADM-2026-001',
        name_bn: 'তানভীর হাসান',
        name_en: 'Tanvir Hasan Updated',
        display_name: 'তানভীর হাসান (Tanvir Hasan Updated)',
        phone_number: '+8801711100005',
        date_of_birth: '2010-05-15',
        gender: 'MALE',
        blood_group: 'B+',
        emergency_contact: '+8801799999999',
        address: 'Uttara, Dhaka',
        status: 'ACTIVE',
        is_archived: false,
        archived_at: null,
        archived_reason: '',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-11-17T00:00:00Z',
      };

      const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue(mockUpdated);

      const result = await studentService.updateStudent('stu-uuid-001', payload);

      expect(patchSpy).toHaveBeenCalledWith('/students/stu-uuid-001/', payload);
      expect(result.name_en).toBe('Tanvir Hasan Updated');
      expect(result.emergency_contact).toBe('+8801799999999');
    });

    it('safely archives a student profile while preserving historical academic records', async () => {
      const mockArchiveResponse = {
        message: 'Student profile archived successfully.',
        student: {
          id: 'stu-uuid-001',
          institution_id: 1,
          user_id: 5,
          student_id: 'STU-2026-0001',
          admission_number: 'ADM-2026-001',
          name_bn: 'তানভীর হাসান',
          name_en: 'Tanvir Hasan',
          display_name: 'তানভীর হাসান (Tanvir Hasan)',
          phone_number: '+8801711100005',
          date_of_birth: '2010-05-15',
          gender: 'MALE',
          blood_group: 'B+',
          emergency_contact: '+8801711100008',
          address: 'Dhanmondi, Dhaka',
          status: 'ARCHIVED' as const,
          is_archived: true,
          archived_at: '2026-11-17T12:00:00Z',
          archived_reason: 'Transferred to another school',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-11-17T12:00:00Z',
        },
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockArchiveResponse);

      const result = await studentService.archiveStudent('stu-uuid-001', {
        reason: 'Transferred to another school',
      });

      expect(postSpy).toHaveBeenCalledWith('/students/stu-uuid-001/archive/', {
        reason: 'Transferred to another school',
      });
      expect(result.student.is_archived).toBe(true);
      expect(result.student.status).toBe('ARCHIVED');
      expect(result.student.archived_reason).toBe('Transferred to another school');
    });
  });
});
