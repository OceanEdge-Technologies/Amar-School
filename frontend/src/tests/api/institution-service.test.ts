import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/lib/api/client', () => ({
  apiClient: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

import { apiClient } from '@/lib/api/client';
import { academicService } from '@/lib/api/academic-service';

const tenant = {
  id: 7,
  name: 'Demo School',
  code: 'demo',
  institution_type: 'SCHOOL',
  status: 'ACTIVE',
  contact_phone: '01700000000',
  settings: { plan: 'PREMIUM' },
};

describe('academicService institution profile', () => {
  beforeEach(() => vi.clearAllMocks());

  it('unwraps the { data: { tenant } } envelope', async () => {
    (apiClient.get as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { tenant } });
    await expect(academicService.getCurrentInstitution()).resolves.toEqual(tenant);
  });

  it('patches institution metadata', async () => {
    (apiClient.patch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(tenant);
    await expect(academicService.updateInstitution(7, { name: 'Demo School' })).resolves.toEqual(
      tenant,
    );
    expect(apiClient.patch).toHaveBeenCalledWith('/institutions/7/', { name: 'Demo School' });
  });
});
