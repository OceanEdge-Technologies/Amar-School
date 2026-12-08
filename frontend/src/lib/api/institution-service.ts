/**
 * Institution onboarding & join-code service.
 *
 * A Head Teacher / Coaching Director signs up without a school, then creates
 * the first institution here with logo and basic info. The response includes
 * the generated join code (shared with teachers, staff, and students) and the
 * default academic year.
 */

import { apiClient } from './client';
import { API_ENDPOINTS } from './endpoints';
import {
  AcademicYearRecord,
  InstitutionMembershipRecord,
  OnboardingPaymentInfo,
  PublicPlanRecord,
} from './types';

export interface OnboardInstitutionPayload {
  name: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  code?: string;
  logo?: File | null;
  eiin_or_reg_no?: string;
  contact_phone?: string;
  contact_email?: string;
  address?: string;
  plan_id?: string;
  plan_code?: string;
}

export interface OnboardInstitutionResponse {
  institution: {
    id: number;
    name: string;
    code: string;
    institution_type: 'SCHOOL' | 'COACHING_CENTER';
    status: string;
    contact_phone?: string;
    contact_email?: string;
    address?: string;
    eiin_or_reg_no?: string;
    logo_url?: string | null;
  };
  membership: InstitutionMembershipRecord;
  academic_year: AcademicYearRecord;
  plan?: PublicPlanRecord | null;
  payment?: OnboardingPaymentInfo | null;
}

export interface JoinCodeLookupResponse {
  id: number;
  name: string;
  code: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  institution_type_display?: string;
  logo_url?: string | null;
  class_id?: string;
  class_name?: string;
  class_type?: 'CLASS_GRADE' | 'COACHING_BATCH';
  class_code?: string;
  academic_year_id?: string | null;
  academic_year_name?: string | null;
}

export const institutionService = {
  /**
   * Create the first institution for the signed-in leadership account
   * (POST /api/v1/institutions/onboard/).
   */
  async onboard(payload: OnboardInstitutionPayload): Promise<OnboardInstitutionResponse> {
    if (payload.logo instanceof File) {
      const formData = new FormData();
      formData.append('name', payload.name);
      formData.append('institution_type', payload.institution_type);
      if (payload.code) formData.append('code', payload.code);
      if (payload.eiin_or_reg_no) formData.append('eiin_or_reg_no', payload.eiin_or_reg_no);
      if (payload.contact_phone) formData.append('contact_phone', payload.contact_phone);
      if (payload.contact_email) formData.append('contact_email', payload.contact_email);
      if (payload.address) formData.append('address', payload.address);
      if (payload.plan_id) formData.append('plan_id', payload.plan_id);
      if (payload.plan_code) formData.append('plan_code', payload.plan_code);
      formData.append('logo', payload.logo);
      return apiClient.post<OnboardInstitutionResponse>(
        API_ENDPOINTS.INSTITUTIONS_ONBOARD.path,
        formData,
      );
    }

    const { logo: _unusedLogo, ...jsonPayload } = payload;
    return apiClient.post<OnboardInstitutionResponse>(
      API_ENDPOINTS.INSTITUTIONS_ONBOARD.path,
      jsonPayload,
    );
  },

  /**
   * Look up an active institution (teachers/staff) or class (students) by join code
   * (GET /api/v1/institutions/join-code/?code=...&role=...).
   */
  async lookupByJoinCode(code: string, role?: string): Promise<JoinCodeLookupResponse> {
    const params: Record<string, string> = { code: code.trim() };
    if (role) params.role = role;
    return apiClient.get<JoinCodeLookupResponse>(API_ENDPOINTS.INSTITUTIONS_JOIN_CODE.path, {
      params,
    });
  },
};
