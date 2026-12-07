/**
 * Amar School Subscription Service (M5.14 / OCE-50, D79 storage snapshot)
 */

import { apiClient } from './client';
import { API_ENDPOINTS } from './endpoints';
import { PublicPlanRecord, SubscriptionSnapshotRecord } from './types';

export interface PendingPaymentResponse {
  payment_required: boolean;
  gateway: string;
  institution: {
    id: number;
    name: string;
    code: string;
    institution_type: 'SCHOOL' | 'COACHING_CENTER';
    status: string;
    logo_url?: string | null;
  } | null;
  payment: {
    id: string;
    provider_reference: string;
    amount: string;
    currency_code: string;
    status: string;
  } | null;
  plan: PublicPlanRecord | null;
  available_plans: PublicPlanRecord[];
}

export interface DemoPaymentConfirmResponse {
  status: string;
  reference: string;
  institution: {
    id: number;
    name: string;
    code: string;
    institution_type: 'SCHOOL' | 'COACHING_CENTER';
    status: string;
    logo_url?: string | null;
  };
  plan: PublicPlanRecord;
}

export const subscriptionService = {
  async getSnapshot(): Promise<SubscriptionSnapshotRecord> {
    return apiClient.get<SubscriptionSnapshotRecord>(API_ENDPOINTS.SUBSCRIPTION_ENTITLEMENTS.path);
  },

  async getPublicPlans(
    institutionType?: 'SCHOOL' | 'COACHING_CENTER',
  ): Promise<PublicPlanRecord[]> {
    return apiClient.get<PublicPlanRecord[]>(API_ENDPOINTS.SUBSCRIPTION_PUBLIC_PLANS.path, {
      params: institutionType ? { institution_type: institutionType } : undefined,
      skipAuthRefresh: true,
    });
  },

  async getPendingPayment(): Promise<PendingPaymentResponse> {
    return apiClient.get<PendingPaymentResponse>(API_ENDPOINTS.SUBSCRIPTION_PENDING_PAYMENT.path);
  },

  async confirmDemoPayment(payload?: {
    reference?: string;
    plan_id?: string;
    institution_id?: number;
    method?: string;
  }): Promise<DemoPaymentConfirmResponse> {
    return apiClient.post<DemoPaymentConfirmResponse>(
      API_ENDPOINTS.SUBSCRIPTION_DEMO_PAYMENT_CONFIRM.path,
      payload || {},
    );
  },

  async startCheckout(payload: {
    plan_id: string;
    institution_id?: number;
  }): Promise<{ reference: string; checkout_url: string; provider: string }> {
    return apiClient.post<{ reference: string; checkout_url: string; provider: string }>(
      '/subscriptions/checkout/',
      payload,
      payload.institution_id ? { institutionId: payload.institution_id } : undefined,
    );
  },
};
