/**
 * Platform Owner / Super Admin Control Service
 * Calls /api/v1/platform/* endpoints restricted to Django is_staff / is_superuser accounts.
 */

import { apiClient } from './client';
import { API_ENDPOINTS, resolveEndpointPath } from './endpoints';

export type ExpiryState = 'EXPIRED' | 'EXPIRING_SOON' | 'ACTIVE' | 'LIFETIME' | 'NO_PLAN';

export interface PlatformIncomeTrendPoint {
  month: string;
  label: string;
  total: string;
  count: number;
}

export interface PlatformIncomeSummary {
  currency_code: string;
  total_revenue: string;
  this_month_revenue: string;
  last_30_days_revenue: string;
  today_revenue: string;
  pending_amount: string;
  paid_count: number;
  pending_count: number;
  monthly_trend: PlatformIncomeTrendPoint[];
}

export interface PlatformInstitutionSummary {
  id: number;
  name: string;
  code: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
  contact_phone: string;
  contact_email: string;
  created_at: string;
  current_plan: {
    id?: string;
    code: string;
    name: string;
    price_amount?: string;
    currency_code?: string;
    student_limit: number | null;
    unlimited_students: boolean;
    storage_limit_bytes: number | null;
    unlimited_storage: boolean;
  } | null;
  plan_status: string | null;
  effective_from: string | null;
  effective_to: string | null;
  days_remaining: number | null;
  expiry_state: ExpiryState;
  student_count: number;
  teacher_count: number;
  total_paid: string;
  last_paid_at: string | null;
}

export interface PlatformPaymentRecord {
  id: string;
  institution: number;
  institution_name: string;
  institution_code: string;
  plan: string;
  plan_code: string;
  plan_name: string;
  provider: string;
  provider_reference: string;
  amount: string;
  currency_code: string;
  status: 'PAID' | 'PENDING' | 'FAILED' | 'CANCELLED';
  callback_payload?: Record<string, unknown>;
  paid_at: string | null;
  created_at: string;
}

export interface PlatformOverviewResponse {
  income: PlatformIncomeSummary;
  institutions: {
    total: number;
    active: number;
    pending: number;
    suspended: number;
    expired_subscriptions: number;
    expiring_soon_count: number;
    no_plan_count: number;
  };
  users: {
    total_users: number;
    active_users: number;
    staff_users: number;
    total_students: number;
    total_teachers: number;
  };
  attention_institutions: PlatformInstitutionSummary[];
  recent_payments: PlatformPaymentRecord[];
}

export interface PlatformPlanRecord {
  id: string;
  code: string;
  name: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  price_amount: string;
  currency_code: string;
  student_limit: number | null;
  unlimited_students: boolean;
  storage_limit_bytes: number | null;
  unlimited_storage: boolean;
  limit_state: string;
  is_active: boolean;
  entitlements: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface PlatformPlanAssignmentRecord {
  id: string;
  plan: PlatformPlanRecord;
  effective_from: string;
  effective_to: string | null;
  status: 'ACTIVE' | 'SUPERSEDED' | 'EXPIRED' | 'CANCELLED';
  assignment_note: string;
  assigned_by_owner: number | null;
  created_at: string;
}

export interface PlatformUserRecord {
  id: number;
  phone_number: string;
  name: string;
  status: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  created_at: string;
  last_login: string | null;
  memberships: Array<{
    institution_id: number;
    institution_name: string;
    role: string;
    status: string;
  }>;
}

export interface PlatformAuditLogRecord {
  id: string;
  action_code: string;
  entity_type: string;
  entity_id: string;
  institution_name: string | null;
  actor_label: string;
  occurred_at: string;
  ip_address: string | null;
}

export const platformService = {
  async getOverview(): Promise<PlatformOverviewResponse> {
    return apiClient.get<PlatformOverviewResponse>(API_ENDPOINTS.PLATFORM_OVERVIEW.path);
  },

  async getInstitutions(params?: {
    search?: string;
    institution_type?: string;
    status?: string;
    expiry?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ count: number; results: PlatformInstitutionSummary[] }> {
    return apiClient.get<{ count: number; results: PlatformInstitutionSummary[] }>(
      API_ENDPOINTS.PLATFORM_INSTITUTIONS.path,
      { params },
    );
  },

  async renewInstitution(
    institutionId: number,
    payload: {
      plan_id?: string | null;
      duration_days?: number;
      effective_to?: string | null;
      record_payment?: boolean;
      payment_amount?: string | number | null;
      payment_method?: string;
      note?: string;
      reactivate_institution?: boolean;
    },
  ): Promise<{
    assignment: PlatformPlanAssignmentRecord;
    payment: PlatformPaymentRecord | null;
    institution_status: string;
  }> {
    const path = resolveEndpointPath(API_ENDPOINTS.PLATFORM_INSTITUTION_RENEW.path, {
      institutionId,
    });
    return apiClient.post(path, payload);
  },

  async controlInstitution(
    institutionId: number,
    payload: {
      status?: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
      name?: string;
      contact_phone?: string;
      contact_email?: string;
      effective_to?: string | null;
      clear_expiry?: boolean;
      note?: string;
    },
  ): Promise<PlatformInstitutionSummary> {
    const path = resolveEndpointPath(API_ENDPOINTS.PLATFORM_INSTITUTION_CONTROL.path, {
      institutionId,
    });
    return apiClient.patch(path, payload);
  },

  async getInstitutionAssignments(
    institutionId: number,
  ): Promise<{ count: number; results: PlatformPlanAssignmentRecord[] }> {
    const path = resolveEndpointPath(API_ENDPOINTS.PLATFORM_INSTITUTION_ASSIGNMENTS.path, {
      institutionId,
    });
    return apiClient.get(path);
  },

  async getPlans(params?: {
    search?: string;
    institution_type?: string;
    is_active?: boolean;
    limit?: number;
  }): Promise<{ count: number; results: PlatformPlanRecord[] }> {
    return apiClient.get(API_ENDPOINTS.PLATFORM_PLANS.path, { params });
  },

  async createPlan(payload: {
    code: string;
    name: string;
    institution_type: 'SCHOOL' | 'COACHING_CENTER';
    price_amount: string | number;
    student_limit?: number | null;
    unlimited_students?: boolean;
    storage_limit_bytes?: number | null;
    unlimited_storage?: boolean;
    is_active?: boolean;
  }): Promise<PlatformPlanRecord> {
    return apiClient.post(API_ENDPOINTS.PLATFORM_PLANS.path, payload);
  },

  async updatePlan(
    planId: string,
    payload: {
      name?: string;
      price_amount?: string | number;
      student_limit?: number | null;
      unlimited_students?: boolean;
      is_active?: boolean;
      entitlements?: Record<string, boolean>;
    },
  ): Promise<PlatformPlanRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.PLATFORM_PLAN_DETAIL.path, { id: planId });
    return apiClient.patch(path, payload);
  },

  async getPayments(params?: {
    search?: string;
    status?: string;
    institution_id?: number;
    limit?: number;
  }): Promise<{ count: number; total_paid_filtered: string; results: PlatformPaymentRecord[] }> {
    return apiClient.get(API_ENDPOINTS.PLATFORM_PAYMENTS.path, { params });
  },

  async recordManualPayment(payload: {
    institution_id: number;
    plan_id?: string | null;
    amount?: string | number | null;
    provider?: string;
    mark_paid?: boolean;
    extend_days?: number;
    note?: string;
  }): Promise<PlatformPaymentRecord> {
    return apiClient.post(API_ENDPOINTS.PLATFORM_PAYMENTS.path, payload);
  },

  async markPaymentPaid(paymentId: string, extendDays?: number): Promise<PlatformPaymentRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.PLATFORM_PAYMENT_MARK_PAID.path, {
      id: paymentId,
    });
    return apiClient.post(path, extendDays ? { extend_days: extendDays } : {});
  },

  async getUsers(params?: {
    search?: string;
    status?: string;
    is_staff?: boolean;
    limit?: number;
  }): Promise<{ count: number; results: PlatformUserRecord[] }> {
    return apiClient.get(API_ENDPOINTS.PLATFORM_USERS.path, { params });
  },

  async updateUser(
    userId: number,
    payload: { is_active?: boolean; is_staff?: boolean; new_pin?: string },
  ): Promise<PlatformUserRecord> {
    const path = resolveEndpointPath(API_ENDPOINTS.PLATFORM_USER_DETAIL.path, { userId });
    return apiClient.patch(path, payload);
  },

  async forceDeleteUser(userId: number): Promise<{ deleted: boolean; id: number }> {
    const path = resolveEndpointPath(API_ENDPOINTS.PLATFORM_USER_DETAIL.path, { userId });
    return apiClient.delete(path);
  },

  async getAuditLogs(params?: {
    search?: string;
    limit?: number;
  }): Promise<{ count: number; results: PlatformAuditLogRecord[] }> {
    return apiClient.get(API_ENDPOINTS.PLATFORM_AUDIT_LOGS.path, { params });
  },
};
