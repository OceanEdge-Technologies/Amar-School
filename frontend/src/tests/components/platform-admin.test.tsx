import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PlatformAdminWorkflow } from '@/components/features/platform-admin-workflow';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { platformService } from '@/lib/api/platform-service';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/platform',
}));

vi.mock('@/lib/api/platform-service', () => ({
  platformService: {
    getOverview: vi.fn(),
    getInstitutions: vi.fn(),
    renewInstitution: vi.fn(),
    controlInstitution: vi.fn(),
    getInstitutionAssignments: vi.fn(),
    getPlans: vi.fn(),
    createPlan: vi.fn(),
    updatePlan: vi.fn(),
    getPayments: vi.fn(),
    recordManualPayment: vi.fn(),
    markPaymentPaid: vi.fn(),
    getUsers: vi.fn(),
    updateUser: vi.fn(),
    forceDeleteUser: vi.fn(),
    getAuditLogs: vi.fn(),
  },
}));

function renderPlatformWorkflow(isPlatformAdmin = true) {
  return render(
    <I18nProvider initialLocale="en">
      <SessionProvider
        initialRole="HEAD_TEACHER"
        initialUser={{
          id: '1',
          phone_number: '+8801856669532',
          name: 'Platform Owner',
          role: 'HEAD_TEACHER',
          institution_id: '',
          institution_name: 'Amar School Platform Admin',
          institution_type: 'SCHOOL',
          is_active: true,
          is_staff: isPlatformAdmin,
          is_superuser: isPlatformAdmin,
        }}
      >
        <PlatformAdminWorkflow />
      </SessionProvider>
    </I18nProvider>,
  );
}

describe('PlatformAdminWorkflow', () => {
  const samplePlan = {
    id: 'plan-1',
    code: 'STANDARD',
    name: 'Standard School Plan',
    institution_type: 'SCHOOL' as const,
    price_amount: '1500.00',
    currency_code: 'BDT',
    student_limit: 250,
    unlimited_students: false,
    storage_limit_bytes: 1024,
    unlimited_storage: false,
    limit_state: 'CAPPED',
    is_active: true,
    entitlements: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  const sampleInst = {
    id: 10,
    name: 'Mirpur Model High School',
    code: 'mirpur-model-10',
    institution_type: 'SCHOOL' as const,
    status: 'ACTIVE' as const,
    contact_phone: '01711000900',
    contact_email: 'info@mirpur.edu.bd',
    created_at: '2026-11-01T00:00:00Z',
    current_plan: {
      id: 'plan-1',
      code: 'STANDARD',
      name: 'Standard School Plan',
      price_amount: '1500.00',
      currency_code: 'BDT',
      student_limit: 250,
      unlimited_students: false,
      storage_limit_bytes: 1024,
      unlimited_storage: false,
    },
    plan_status: 'ACTIVE',
    effective_from: '2026-11-10T00:00:00Z',
    effective_to: '2026-12-10T00:00:00Z',
    days_remaining: -2,
    expiry_state: 'EXPIRED' as const,
    student_count: 42,
    teacher_count: 6,
    total_paid: '3000.00',
    last_paid_at: '2026-11-10T00:00:00Z',
  };

  const samplePayment = {
    id: 'pay-1',
    institution: 10,
    institution_name: 'Mirpur Model High School',
    institution_code: 'mirpur-model-10',
    plan: 'plan-1',
    plan_code: 'STANDARD',
    plan_name: 'Standard School Plan',
    provider: 'bkash',
    provider_reference: 'REF-1001',
    amount: '1500.00',
    currency_code: 'BDT',
    status: 'PAID' as const,
    paid_at: '2026-11-10T00:00:00Z',
    created_at: '2026-11-10T00:00:00Z',
  };

  const sampleUsers = [
    {
      id: 1,
      phone_number: '+8801856669532',
      name: 'Platform Owner',
      status: 'ACTIVE',
      is_active: true,
      is_staff: true,
      is_superuser: true,
      created_at: '2026-10-01T00:00:00Z',
      last_login: null,
      memberships: [],
    },
    {
      id: 22,
      phone_number: '+8801722000101',
      name: 'Dr. Kamal Hossain',
      status: 'ACTIVE',
      is_active: true,
      is_staff: false,
      is_superuser: false,
      created_at: '2026-11-01T00:00:00Z',
      last_login: null,
      memberships: [
        {
          institution_id: 10,
          institution_name: 'Mirpur Model High School',
          role: 'TEACHER',
          status: 'ACTIVE',
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(platformService.getOverview).mockResolvedValue({
      income: {
        currency_code: 'BDT',
        total_revenue: '15000.00',
        this_month_revenue: '4500.00',
        last_30_days_revenue: '4500.00',
        today_revenue: '1500.00',
        pending_amount: '500.00',
        paid_count: 8,
        pending_count: 1,
        monthly_trend: [{ month: '2026-12', label: 'Dec 2026', total: '4500.00', count: 3 }],
      },
      institutions: {
        total: 4,
        active: 3,
        pending: 0,
        suspended: 1,
        expired_subscriptions: 1,
        expiring_soon_count: 1,
        no_plan_count: 0,
      },
      users: {
        total_users: 25,
        active_users: 24,
        staff_users: 1,
        total_students: 18,
        total_teachers: 6,
      },
      attention_institutions: [sampleInst],
      recent_payments: [samplePayment],
    });
    vi.mocked(platformService.getInstitutions).mockResolvedValue({
      count: 1,
      results: [sampleInst],
    });
    vi.mocked(platformService.getPlans).mockResolvedValue({ count: 1, results: [samplePlan] });
    vi.mocked(platformService.getPayments).mockResolvedValue({
      count: 1,
      total_paid_filtered: '1500.00',
      results: [samplePayment],
    });
    vi.mocked(platformService.getUsers).mockResolvedValue({ count: 2, results: sampleUsers });
    vi.mocked(platformService.getAuditLogs).mockResolvedValue({ count: 0, results: [] });
  });

  it('blocks non-staff users with an alert banner', () => {
    renderPlatformWorkflow(false);
    expect(screen.getByRole('alert')).toHaveTextContent(/restricted to superuser/i);
  });

  it('shows income KPIs and renews an expired school subscription', async () => {
    vi.mocked(platformService.renewInstitution).mockResolvedValue({
      assignment: {
        id: 'assign-1',
        plan: samplePlan,
        effective_from: '2026-12-12T00:00:00Z',
        effective_to: '2027-01-11T00:00:00Z',
        status: 'ACTIVE',
        assignment_note: 'Renewed',
        assigned_by_owner: 1,
        created_at: '2026-12-12T00:00:00Z',
      },
      payment: samplePayment,
      institution_status: 'ACTIVE',
    });

    renderPlatformWorkflow(true);

    expect(await screen.findByText('৳15,000')).toBeInTheDocument();
    expect(screen.getAllByText('Mirpur Model High School').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Renew' }));
    expect(await screen.findByText('Renew / Extend Subscription')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+90 Days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Renewal' }));

    await waitFor(() =>
      expect(platformService.renewInstitution).toHaveBeenCalledWith(
        10,
        expect.objectContaining({
          plan_id: 'plan-1',
          duration_days: 90,
          record_payment: true,
          reactivate_institution: true,
        }),
      ),
    );
  });

  it('allows switching tabs to manage plans, payments, and force delete users', async () => {
    vi.mocked(platformService.forceDeleteUser).mockResolvedValue({ deleted: true, id: 22 });

    renderPlatformWorkflow(true);
    await screen.findByText('৳15,000');

    fireEvent.click(screen.getByRole('tab', { name: /Users/i }));
    expect(await screen.findByText('Dr. Kamal Hossain')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete +8801722000101' }));
    expect(await screen.findByText('Permanently delete user?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete User' }));

    await waitFor(() => expect(platformService.forceDeleteUser).toHaveBeenCalledWith(22));
  });
});
