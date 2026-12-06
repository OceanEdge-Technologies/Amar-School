/**
 * Amar School Canonical Academic & Enrollment Service (M7.3 / OCE-80)
 * Integrates directly with versioned M5.1 Academic Structure APIs (/api/v1/academic-years/*,
 * /api/v1/classes/*, /api/v1/holidays/*, /api/v1/enrollments/*, /api/v1/institutions/:id/memberships/).
 * Preserves tenant isolation via X-Institution-ID, enforces DEC-05 (no section exposure in UI),
 * and supports single active academic year policy (D29).
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  BulkPromotePayload,
  BulkPromoteResponse,
  CreateAcademicYearPayload,
  CreateClassPayload,
  CreateEnrollmentPayload,
  CreateHolidayPayload,
  EnrollmentRecord,
  HolidayRecord,
  InstitutionMembershipRecord,
  PromoteStudentPayload,
  RequestOptions,
  UpdateClassPayload,
} from './types';

export interface TenantInstitutionRecord {
  id: number;
  name: string;
  code: string;
  institution_type: string;
  status: string;
  contact_phone?: string;
  contact_email?: string;
  address?: string;
  eiin_or_reg_no?: string;
  logo_url?: string | null;
  settings?: Record<string, unknown>;
}

export interface InstitutionUpdatePayload {
  name?: string;
  contact_phone?: string;
  contact_email?: string;
  address?: string;
  eiin_or_reg_no?: string;
  logo?: File | null;
}

export const academicService = {
  /**
   * Retrieve the current tenant institution (GET /institutions/current/).
   * The backend wraps the tenant in `{ data: { tenant } }`.
   */
  async getCurrentInstitution(): Promise<TenantInstitutionRecord> {
    const res = await apiClient.get<{ data: { tenant: TenantInstitutionRecord } }>(
      API_ENDPOINTS.INSTITUTIONS_CURRENT.path,
    );
    return res.data.tenant;
  },

  /** Update institution metadata (PATCH /institutions/:id/). */
  async updateInstitution(
    id: string | number,
    payload: InstitutionUpdatePayload,
  ): Promise<TenantInstitutionRecord> {
    if (payload.logo instanceof File) {
      const formData = new FormData();
      if (payload.name !== undefined) formData.append('name', payload.name);
      if (payload.contact_phone !== undefined)
        formData.append('contact_phone', payload.contact_phone);
      if (payload.contact_email !== undefined)
        formData.append('contact_email', payload.contact_email);
      if (payload.address !== undefined) formData.append('address', payload.address);
      if (payload.eiin_or_reg_no !== undefined)
        formData.append('eiin_or_reg_no', payload.eiin_or_reg_no);
      formData.append('logo', payload.logo);
      return apiClient.patch<TenantInstitutionRecord>(`/institutions/${id}/`, formData);
    }
    const { logo: _unusedLogo, ...rest } = payload;
    return apiClient.patch<TenantInstitutionRecord>(`/institutions/${id}/`, rest);
  },

  // ============================================================================
  // Academic Years (D29 Single Active Year Policy)
  // ============================================================================

  /**
   * List academic years for current institution (GET /api/v1/academic-years/)
   */
  async getAcademicYears(params?: {
    is_active?: boolean;
    status?: string;
  }): Promise<AcademicYearRecord[]> {
    return apiClient.get<AcademicYearRecord[]>(API_ENDPOINTS.ACADEMIC_YEARS.path, {
      params,
    });
  },

  /**
   * Create new academic year (POST /api/v1/academic-years/)
   */
  async createAcademicYear(payload: CreateAcademicYearPayload): Promise<AcademicYearRecord> {
    return apiClient.post<AcademicYearRecord>(API_ENDPOINTS.ACADEMIC_YEARS.path, payload);
  },

  /**
   * Activate academic year per D29 (POST /api/v1/academic-years/:id/activate/)
   * Automatically deactivates previously active year.
   */
  async activateAcademicYear(id: string): Promise<AcademicYearRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.ACADEMIC_YEAR_ACTIVATE.path, { id });
    return apiClient.post<AcademicYearRecord>(path);
  },

  /**
   * Archive academic year (POST /api/v1/academic-years/:id/archive/)
   */
  async archiveAcademicYear(id: string): Promise<AcademicYearRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.ACADEMIC_YEAR_ARCHIVE.path, { id });
    return apiClient.post<AcademicYearRecord>(path);
  },

  // ============================================================================
  // Classes & Coaching Batches (DEC-05: Sections in Data Model Only)
  // ============================================================================

  /**
   * List classes or coaching batches for active year / tenant (GET /api/v1/classes/)
   */
  async getClasses(params?: {
    class_type?: 'CLASS_GRADE' | 'COACHING_BATCH';
    academic_year_id?: string;
    is_active?: boolean;
  }): Promise<AcademicClassRecord[]> {
    return apiClient.get<AcademicClassRecord[]>(API_ENDPOINTS.CLASSES_GRADES_BATCHES.path, {
      params,
    });
  },

  /**
   * Create class or coaching batch (POST /api/v1/classes/)
   */
  async createClass(
    payload: CreateClassPayload,
    options?: RequestOptions,
  ): Promise<AcademicClassRecord> {
    const path = API_ENDPOINTS.CLASSES_GRADES_BATCHES.path;
    if (options) {
      return apiClient.post<AcademicClassRecord>(path, payload, options);
    }
    return apiClient.post<AcademicClassRecord>(path, payload);
  },

  /**
   * Archive class or coaching batch (POST /api/v1/classes/:id/archive/)
   */
  async archiveClass(id: string): Promise<AcademicClassRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.CLASS_ARCHIVE.path, { id });
    return apiClient.post<AcademicClassRecord>(path);
  },

  /**
   * Update a class or coaching batch (PATCH /api/v1/classes/:id/)
   */
  async updateClass(id: string, payload: UpdateClassPayload): Promise<AcademicClassRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.CLASS_DETAIL.path, { id });
    return apiClient.patch<AcademicClassRecord>(path, payload);
  },

  // ============================================================================
  // Institution & National Holidays
  // ============================================================================

  /**
   * List holidays for institution calendar (GET /api/v1/holidays/)
   */
  async getHolidays(params?: {
    academic_year_id?: string;
    holiday_type?: string;
    from_date?: string;
    to_date?: string;
  }): Promise<HolidayRecord[]> {
    return apiClient.get<HolidayRecord[]>(API_ENDPOINTS.HOLIDAYS.path, {
      params,
    });
  },

  /**
   * Register new holiday (POST /api/v1/holidays/)
   */
  async createHoliday(payload: CreateHolidayPayload): Promise<HolidayRecord> {
    return apiClient.post<HolidayRecord>(API_ENDPOINTS.HOLIDAYS.path, payload);
  },

  /**
   * Delete holiday by ID (DELETE /api/v1/holidays/:id/)
   */
  async deleteHoliday(id: string): Promise<{ detail?: string }> {
    const path = resolveEndpointPath(API_ENDPOINTS.HOLIDAY_DETAIL.path, { id });
    return apiClient.delete<{ detail?: string }>(path);
  },

  // ============================================================================
  // Student Enrollments & Promotion Lifecycles
  // ============================================================================

  /**
   * List enrollments for institution (GET /api/v1/enrollments/)
   */
  async getEnrollments(params?: {
    academic_year_id?: string;
    class_id?: string;
    student_id?: number | string;
    status?: string;
  }): Promise<EnrollmentRecord[]> {
    return apiClient.get<EnrollmentRecord[]>(API_ENDPOINTS.ENROLLMENTS.path, {
      params,
    });
  },

  /**
   * Enroll a student into a class/batch (POST /api/v1/enrollments/)
   */
  async enrollStudent(payload: CreateEnrollmentPayload): Promise<EnrollmentRecord> {
    return apiClient.post<EnrollmentRecord>(API_ENDPOINTS.ENROLLMENTS.path, payload);
  },

  /**
   * Promote individual student to target class and academic year (POST /api/v1/enrollments/:id/promote/)
   */
  async promoteStudent(
    enrollmentId: string,
    payload: PromoteStudentPayload,
  ): Promise<EnrollmentRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.ENROLLMENT_PROMOTE.path, { id: enrollmentId });
    return apiClient.post<EnrollmentRecord>(path, payload);
  },

  /**
   * Bulk promote entire class or selected students (POST /api/v1/enrollments/bulk-promote/)
   */
  async bulkPromote(payload: BulkPromotePayload): Promise<BulkPromoteResponse> {
    return apiClient.post<BulkPromoteResponse>(
      API_ENDPOINTS.ENROLLMENTS_BULK_PROMOTE.path,
      payload,
    );
  },

  /**
   * Mark student enrollment as withdrawn (POST /api/v1/enrollments/:id/withdraw/)
   */
  async withdrawStudent(enrollmentId: string): Promise<EnrollmentRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.ENROLLMENT_WITHDRAW.path, { id: enrollmentId });
    return apiClient.post<EnrollmentRecord>(path);
  },

  // ============================================================================
  // Faculty & Staff Memberships (M3 / OCE-64 Verified Endpoint)
  // ============================================================================

  /**
   * List institution memberships filtered by role (e.g. TEACHER)
   * (GET /api/v1/institutions/:institutionId/memberships/?role=TEACHER)
   */
  async getInstitutionMemberships(
    institutionId?: string | number | null,
    role?: string,
  ): Promise<InstitutionMembershipRecord[]> {
    if (!institutionId) return [];
    const path = resolveEndpointPath(API_ENDPOINTS.MEMBERSHIPS_LIST_CREATE.path, {
      institutionId: String(institutionId),
    });
    return apiClient.get<InstitutionMembershipRecord[]>(path, {
      params: role ? { role } : undefined,
    });
  },

  /**
   * Convenience helper to retrieve faculty roster
   */
  async getTeachers(
    institutionId?: string | number | null,
  ): Promise<InstitutionMembershipRecord[]> {
    return this.getInstitutionMemberships(institutionId, 'TEACHER');
  },

  /**
   * List pending membership registrations awaiting administrator approval (DEC-07).
   */
  async getPendingMemberships(
    institutionId?: string | number | null,
  ): Promise<InstitutionMembershipRecord[]> {
    const memberships = await this.getInstitutionMemberships(institutionId);
    return memberships.filter(
      (membership) => membership.status === 'PENDING' || membership.status === 'PENDING_APPROVAL',
    );
  },

  /**
   * Approve a pending institution membership (POST .../memberships/:id/approve/).
   */
  async approveMembership(
    institutionId: string | number,
    membershipId: number,
    payload: {
      student?: {
        student_id: string;
        academic_year_id: string;
        class_grade_id: string;
        roll_number?: string;
        guardian_name?: string;
        guardian_phone?: string;
      };
    } = {},
  ): Promise<InstitutionMembershipRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.MEMBERSHIP_APPROVE.path, {
      institutionId: String(institutionId),
      id: String(membershipId),
    });
    return apiClient.post<InstitutionMembershipRecord>(path, payload, { institutionId });
  },

  /**
   * Reject a pending institution membership (POST .../memberships/:id/reject/).
   */
  async rejectMembership(
    institutionId: string | number,
    membershipId: number,
    reason = '',
  ): Promise<InstitutionMembershipRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.MEMBERSHIP_REJECT.path, {
      institutionId: String(institutionId),
      id: String(membershipId),
    });
    return apiClient.post<InstitutionMembershipRecord>(path, { reason }, { institutionId });
  },
};
