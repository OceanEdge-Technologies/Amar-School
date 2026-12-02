/**
 * Institution onboarding service.
 *
 * A Head Teacher / Coaching Director signs up without a school, then creates
 * the first institution here. The response includes the generated join code
 * (shared with teachers and students) and the default academic year.
 */

import { apiClient } from './client';
import { API_ENDPOINTS } from './endpoints';
import { AcademicYearRecord, InstitutionMembershipRecord } from './types';

export interface OnboardInstitutionPayload {
  name: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  code?: string;
}

export interface OnboardInstitutionResponse {
  institution: {
    id: number;
    name: string;
    code: string;
    institution_type: 'SCHOOL' | 'COACHING_CENTER';
    status: string;
  };
  membership: InstitutionMembershipRecord;
  academic_year: AcademicYearRecord;
}

export const institutionService = {
  /**
   * Create the first institution for the signed-in leadership account
   * (POST /api/v1/institutions/onboard/).
   */
  async onboard(payload: OnboardInstitutionPayload): Promise<OnboardInstitutionResponse> {
    return apiClient.post<OnboardInstitutionResponse>(
      API_ENDPOINTS.INSTITUTIONS_ONBOARD.path,
      payload,
    );
  },
};
