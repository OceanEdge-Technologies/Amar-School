/**
 * Amar School Canonical Student Service (M5.2 / OCE-38)
 * Integrates directly with versioned M5.2 Student Profile APIs (/api/v1/students/*).
 * Preserves tenant isolation via X-Institution-ID, enforces DEC-05 (enrollment history preservation),
 * and provides typed student demographic CRUD operations.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  ArchiveStudentPayload,
  CreateStudentPayload,
  PaginatedResponse,
  RequestOptions,
  StudentProfileRecord,
  UpdateStudentPayload,
} from './types';

export interface StudentListParams extends Record<
  string,
  string | number | boolean | (string | number)[] | null | undefined
> {
  search?: string;
  class_grade?: string;
  academic_year?: string;
  status?: string;
  is_archived?: boolean;
  include_archived?: boolean;
  page?: number;
  page_size?: number;
}

export const studentService = {
  /**
   * List student profiles for current institution (GET /api/v1/students/)
   */
  async getStudents(params?: StudentListParams): Promise<PaginatedResponse<StudentProfileRecord>> {
    return apiClient.get<PaginatedResponse<StudentProfileRecord>>(
      API_ENDPOINTS.STUDENTS_MANAGEMENT.path,
      {
        params,
      },
    );
  },

  /**
   * Retrieve a single student profile by UUID or student ID code (GET /api/v1/students/:id/)
   */
  async getStudent(id: string): Promise<StudentProfileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.STUDENT_DETAIL.path, { id });
    return apiClient.get<StudentProfileRecord>(path);
  },

  /**
   * Create a new student profile with initial enrollment and guardian (POST /api/v1/students/)
   */
  async createStudent(payload: CreateStudentPayload): Promise<StudentProfileRecord> {
    return apiClient.post<StudentProfileRecord>(API_ENDPOINTS.STUDENTS_MANAGEMENT.path, payload);
  },

  /**
   * Partially update student demographic fields (PATCH /api/v1/students/:id/)
   */
  async updateStudent(id: string, payload: UpdateStudentPayload): Promise<StudentProfileRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.STUDENT_DETAIL.path, { id });
    return apiClient.patch<StudentProfileRecord>(path, payload);
  },

  /**
   * Archive a student profile preserving historical academic records (POST /api/v1/students/:id/archive/)
   */
  async archiveStudent(
    id: string,
    payload: ArchiveStudentPayload = {},
  ): Promise<{ message: string; student: StudentProfileRecord }> {
    const path = resolveEndpointPath(API_ENDPOINTS.STUDENT_ARCHIVE.path, { id });
    return apiClient.post<{ message: string; student: StudentProfileRecord }>(path, payload);
  },
};

export const studentImportService = {
  async preview(
    file: File,
    options?: RequestOptions,
  ): Promise<import('./types').StudentImportPreview> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return apiClient.post(API_ENDPOINTS.STUDENT_IMPORT_PREVIEW.path, formData, options);
  },

  async commit(
    file: File,
    options?: RequestOptions,
  ): Promise<{ created: number; errors: import('./types').StudentImportError[] }> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return apiClient.post(API_ENDPOINTS.STUDENT_IMPORT_COMMIT.path, formData, options);
  },
};
