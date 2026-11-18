/**
 * Unit & Contract Tests for Amar School Teacher Service (M5.3 / OCE-39)
 * Validates directory reads, teacher CRUD, subject catalogue operations,
 * teacher-subject assignments and the ensureSubjects resolution helper.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/lib/api/client';
import { teacherService } from '@/lib/api/teacher-service';

const directoryRow = {
  membership_id: 1,
  profile_id: 'teacher-profile-1',
  user_id: 11,
  name_bn: 'আমিনা খাতুন',
  name_en: 'Amina Khatun',
  phone_number: '+8801811100002',
  role: 'TEACHER',
  designation: 'Assistant Teacher',
  employee_code: 'EMP-001',
  status: 'ACTIVE' as const,
  joined_at: '2026-01-01T00:00:00Z',
  subjects: [{ id: 'subject-1', name: 'গণিত', code: 'MATH' }],
};

const profileRecord = {
  id: 'teacher-profile-1',
  institution_id: 1,
  membership_id: 1,
  user_id: 11,
  name_bn: 'আমিনা খাতুন',
  name_en: 'Amina Khatun',
  phone_number: '+8801811100002',
  role: 'TEACHER' as const,
  designation: 'Assistant Teacher',
  employee_code: 'EMP-001',
  status: 'ACTIVE' as const,
  joined_at: '2026-01-01T00:00:00Z',
  subjects: [],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const subjectRecord = {
  id: 'subject-1',
  institution_id: 1,
  name: 'গণিত',
  code: 'MATH',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('Teacher Service (OCE-39 / M5.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists the staff directory with filters and pagination', async () => {
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue({ count: 1, results: [directoryRow] });

    const response = await teacherService.getTeachers({
      search: 'Amina',
      role: 'TEACHER',
      limit: 50,
    });

    expect(getSpy).toHaveBeenCalledWith('/teachers/', {
      params: { search: 'Amina', role: 'TEACHER', limit: 50 },
    });
    expect(response.results[0].profile_id).toBe('teacher-profile-1');
  });

  it('creates a teacher with bilingual names and identity phone', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(profileRecord);

    const payload = {
      name_bn: 'আমিনা খাতুন',
      name_en: 'Amina Khatun',
      phone_number: '01811100002',
      role: 'TEACHER' as const,
      employee_code: 'EMP-001',
      designation: 'Assistant Teacher',
    };

    const created = await teacherService.createTeacher(payload);

    expect(postSpy).toHaveBeenCalledWith('/teachers/', payload);
    expect(created.membership_id).toBe(1);
  });

  it('reads and updates a single teacher profile', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(profileRecord);
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue(profileRecord);

    await teacherService.getTeacher('teacher-profile-1');
    expect(getSpy).toHaveBeenCalledWith('/teachers/teacher-profile-1/');

    await teacherService.updateTeacher('teacher-profile-1', { designation: 'Senior Teacher' });
    expect(patchSpy).toHaveBeenCalledWith('/teachers/teacher-profile-1/', {
      designation: 'Senior Teacher',
    });
  });

  it('deactivates and reactivates a teaching membership', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(profileRecord);

    await teacherService.deactivateTeacher('teacher-profile-1');
    expect(postSpy).toHaveBeenCalledWith('/teachers/teacher-profile-1/deactivate/', {});

    await teacherService.reactivateTeacher('teacher-profile-1');
    expect(postSpy).toHaveBeenCalledWith('/teachers/teacher-profile-1/reactivate/', {});
  });

  it('assigns and unassigns subject specialisations', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(subjectRecord);
    const deleteSpy = vi
      .spyOn(apiClient, 'delete')
      .mockResolvedValue({ message: 'Subject unassigned successfully.' });

    await teacherService.assignSubject('teacher-profile-1', 'subject-1');
    expect(postSpy).toHaveBeenCalledWith('/teachers/teacher-profile-1/subjects/', {
      subject_id: 'subject-1',
    });

    await teacherService.unassignSubject('teacher-profile-1', 'subject-1');
    expect(deleteSpy).toHaveBeenCalledWith('/teachers/teacher-profile-1/subjects/subject-1/');
  });

  it('performs subject catalogue create, update and deactivate', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(subjectRecord);
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue(subjectRecord);

    await teacherService.createSubject({ name: 'গণিত', code: 'MATH' });
    expect(postSpy).toHaveBeenCalledWith('/subjects/', { name: 'গণিত', code: 'MATH' });

    await teacherService.updateSubject('subject-1', { name: 'উচ্চতর গণিত' });
    expect(patchSpy).toHaveBeenCalledWith('/subjects/subject-1/', { name: 'উচ্চতর গণিত' });

    await teacherService.deactivateSubject('subject-1');
    expect(postSpy).toHaveBeenCalledWith('/subjects/subject-1/deactivate/', {});
  });

  it('resolves existing, missing and deactivated subject names', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      count: 2,
      results: [
        subjectRecord,
        { ...subjectRecord, id: 'subject-2', name: 'পদার্থবিজ্ঞান', code: 'PHY', is_active: false },
      ],
    });
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      ...subjectRecord,
      id: 'subject-3',
      name: 'রসায়ন',
      code: '',
    });
    vi.spyOn(apiClient, 'patch').mockResolvedValue({
      ...subjectRecord,
      id: 'subject-2',
      name: 'পদার্থবিজ্ঞান',
      code: 'PHY',
      is_active: true,
    });

    const resolved = await teacherService.ensureSubjects(['গণিত', 'পদার্থবিজ্ঞান', 'রসায়ন']);

    expect(resolved.map((subject) => subject.id)).toEqual(['subject-1', 'subject-2', 'subject-3']);
    expect(apiClient.patch).toHaveBeenCalledWith('/subjects/subject-2/', { is_active: true });
    expect(apiClient.post).toHaveBeenCalledWith('/subjects/', { name: 'রসায়ন' });
  });

  it('returns no subjects for an empty name list', async () => {
    const getSpy = vi.spyOn(apiClient, 'get');
    const resolved = await teacherService.ensureSubjects(['  ', '']);
    expect(resolved).toEqual([]);
    expect(getSpy).not.toHaveBeenCalled();
  });
});
