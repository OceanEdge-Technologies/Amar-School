/**
 * Amar School Subscription Service (M5.14 / OCE-50, D79 storage snapshot)
 */

import { apiClient } from './client';
import { API_ENDPOINTS } from './endpoints';
import { SubscriptionSnapshotRecord } from './types';

export const subscriptionService = {
  async getSnapshot(): Promise<SubscriptionSnapshotRecord> {
    return apiClient.get<SubscriptionSnapshotRecord>(
      API_ENDPOINTS.SUBSCRIPTION_ENTITLEMENTS.path,
    );
  },
};
