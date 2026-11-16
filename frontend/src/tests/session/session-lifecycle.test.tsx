/**
 * Integration Tests for Session Lifecycle, Context, and Route Protection (M7.2 / OCE-79)
 * Tests session restoration, silent refresh fallback, login, logout, expiry,
 * multi-tenant switching, and role-based route permissions.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { SessionProvider, useSession } from '@/lib/session/session-context';
import { authService } from '@/lib/api/auth-service';
import { tokenStore } from '@/lib/api/token-store';
import { ApiError } from '@/lib/api/errors';
import { apiClient } from '@/lib/api/client';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(),
}));

function SessionConsumer() {
  const {
    user,
    currentRole,
    institutionType,
    institutionName,
    institutionId,
    isAuthenticated,
    isLoading,
    sessionStatus,
    memberships,
    permissions,
    login,
    logout,
    switchInstitution,
    switchRole,
    isRouteAllowed,
  } = useSession();

  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  return (
    <div>
      <div data-testid="status">{sessionStatus}</div>
      <div data-testid="is-authenticated">{String(isAuthenticated)}</div>
      <div data-testid="is-loading">{String(isLoading)}</div>
      <div data-testid="user-phone">{user.phone_number}</div>
      <div data-testid="user-name">{user.name}</div>
      <div data-testid="current-role">{currentRole}</div>
      <div data-testid="institution-type">{institutionType}</div>
      <div data-testid="institution-id">{institutionId || 'none'}</div>
      <div data-testid="institution-name">{institutionName}</div>
      <div data-testid="memberships-count">{memberships.length}</div>
      <div data-testid="permissions">{permissions.join(',')}</div>
      <div data-testid="route-settings-allowed">{String(isRouteAllowed('/settings'))}</div>
      <div data-testid="route-students-allowed">{String(isRouteAllowed('/students'))}</div>
      {errorMsg && <div data-testid="error-message">{errorMsg}</div>}

      <button
        onClick={async () => {
          try {
            await login('01711000001', '123456');
          } catch (e: any) {
            setErrorMsg(e.message);
          }
        }}
        data-testid="btn-login"
      >
        Login
      </button>
      <button
        onClick={async () => {
          try {
            await switchInstitution('202');
          } catch (e: any) {
            setErrorMsg(e.message);
          }
        }}
        data-testid="btn-switch-inst"
      >
        Switch Inst
      </button>
      <button onClick={() => switchRole('STUDENT')} data-testid="btn-switch-role">
        Switch Role
      </button>
      <button onClick={() => logout()} data-testid="btn-logout">
        Logout
      </button>
    </div>
  );
}

describe('Session Lifecycle & Context Integration (OCE-79)', () => {
  beforeEach(() => {
    tokenStore.clear();
    mockPush.mockClear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Session Auto-Restoration on Boot', () => {
    it('restores authenticated session when getMe succeeds', async () => {
      const mockMe = {
        user: {
          id: 1,
          phone_number: '+8801711000001',
          name: 'মাওলানা রফিকুল ইসলাম',
          status: 'ACTIVE' as const,
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
        memberships: [
          {
            id: 10,
            institution: 101,
            institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
            role: 'HEAD_TEACHER',
            status: 'ACTIVE' as const,
            is_primary: true,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
      };

      vi.spyOn(authService, 'getMe').mockResolvedValue(mockMe);
      vi.spyOn(authService, 'getMyPermissions').mockResolvedValue({
        institution_id: 101,
        institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
        institution_type: 'SCHOOL',
        role: 'HEAD_TEACHER',
        permissions: ['academic:manage', 'students:read'],
        plan: 'STANDARD',
        entitlements: ['attendance:read'],
      });

      render(
        <SessionProvider autoRestoreSession={true}>
          <SessionConsumer />
        </SessionProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status')).toHaveTextContent('AUTHENTICATED');
      });

      expect(screen.getByTestId('is-authenticated')).toHaveTextContent('true');
      expect(screen.getByTestId('user-phone')).toHaveTextContent('+8801711000001');
      expect(screen.getByTestId('current-role')).toHaveTextContent('HEAD_TEACHER');
      expect(screen.getByTestId('institution-id')).toHaveTextContent('101');
      expect(screen.getByTestId('permissions')).toHaveTextContent('academic:manage');
    });

    it('falls back to silent refresh when initial getMe receives 401', async () => {
      // First getMe fails with 401
      const getMeSpy = vi
        .spyOn(authService, 'getMe')
        .mockRejectedValueOnce(ApiError.unauthorized('Token expired', 'TOKEN_EXPIRED'))
        .mockResolvedValueOnce({
          user: {
            id: 2,
            phone_number: '+8801711000002',
            name: 'তানভীর আহমেদ',
            status: 'ACTIVE' as const,
            is_active: true,
            created_at: '2026-01-01T00:00:00Z',
          },
          memberships: [
            {
              id: 20,
              institution: 202,
              institution_name: 'অগ্রণী সাইন্স কোচিং',
              role: 'COACHING_DIRECTOR',
              status: 'ACTIVE' as const,
              is_primary: true,
              created_at: '2026-01-01T00:00:00Z',
            },
          ],
        });

      vi.spyOn(authService, 'silentRefreshToken').mockResolvedValue('new-fresh-access-token');
      vi.spyOn(authService, 'getMyPermissions').mockResolvedValue({
        institution_id: 202,
        institution_name: 'অগ্রণী সাইন্স কোচিং',
        institution_type: 'COACHING_CENTER',
        role: 'COACHING_DIRECTOR',
        permissions: ['batches:manage'],
        plan: 'STANDARD',
        entitlements: ['batches:manage'],
      });

      render(
        <SessionProvider autoRestoreSession={true}>
          <SessionConsumer />
        </SessionProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status')).toHaveTextContent('AUTHENTICATED');
      });

      expect(getMeSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('current-role')).toHaveTextContent('COACHING_DIRECTOR');
      expect(screen.getByTestId('institution-type')).toHaveTextContent('COACHING_CENTER');
    });

    it('sets unauthenticated status when both getMe and silent refresh fail', async () => {
      vi.spyOn(authService, 'getMe').mockRejectedValue(
        ApiError.unauthorized('Token invalid', 'TOKEN_INVALID'),
      );
      vi.spyOn(authService, 'silentRefreshToken').mockResolvedValue(null);

      render(
        <SessionProvider autoRestoreSession={true}>
          <SessionConsumer />
        </SessionProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status')).toHaveTextContent('UNAUTHENTICATED');
      });

      expect(screen.getByTestId('is-authenticated')).toHaveTextContent('false');
      expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
    });

    it('sets pending approval status when restored user status is PENDING', async () => {
      vi.spyOn(authService, 'getMe').mockResolvedValue({
        user: {
          id: 3,
          phone_number: '+8801711000003',
          name: 'অপেক্ষমাণ শিক্ষক',
          status: 'PENDING' as const,
          is_active: false,
          created_at: '2026-01-01T00:00:00Z',
        },
        memberships: [
          {
            id: 30,
            institution: 101,
            institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
            role: 'TEACHER',
            status: 'PENDING' as const,
            is_primary: true,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
      });

      render(
        <SessionProvider autoRestoreSession={true}>
          <SessionConsumer />
        </SessionProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status')).toHaveTextContent('PENDING_APPROVAL');
      });

      expect(screen.getByTestId('is-authenticated')).toHaveTextContent('false');
    });
  });

  describe('Login & Logout Actions', () => {
    it('login updates context, sets in-memory token, and resolves permissions', async () => {
      vi.spyOn(authService, 'login').mockResolvedValue({
        access_token: 'live-access-token',
        refresh_token: 'live-refresh-token',
        token_type: 'Bearer',
        expires_in: 900,
        user: {
          id: 4,
          phone_number: '+8801711000004',
          name: 'আহমেদ জিয়া',
          status: 'ACTIVE' as const,
          created_at: '2026-01-01T00:00:00Z',
        },
        memberships: [
          {
            id: 40,
            institution: 101,
            institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
            role: 'TEACHER',
            status: 'ACTIVE' as const,
            is_primary: true,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
      });

      vi.spyOn(authService, 'getMyPermissions').mockResolvedValue({
        institution_id: 101,
        institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
        institution_type: 'SCHOOL',
        role: 'TEACHER',
        permissions: ['attendance:write', 'marks:entry'],
        plan: 'STANDARD',
        entitlements: [],
      });

      render(
        <SessionProvider autoRestoreSession={false}>
          <SessionConsumer />
        </SessionProvider>,
      );

      const loginBtn = screen.getByTestId('btn-login');
      await act(async () => {
        loginBtn.click();
      });

      await waitFor(() => {
        expect(screen.getByTestId('status')).toHaveTextContent('AUTHENTICATED');
      });

      expect(screen.getByTestId('user-phone')).toHaveTextContent('+8801711000004');
      expect(screen.getByTestId('current-role')).toHaveTextContent('TEACHER');
      expect(screen.getByTestId('permissions')).toHaveTextContent('attendance:write');
    });

    it('logout revokes backend session, resets context, and redirects to /login', async () => {
      const logoutSpy = vi.spyOn(authService, 'logout').mockResolvedValue({
        detail: 'Logged out successfully.',
      });

      render(
        <SessionProvider autoRestoreSession={false} initialRole="HEAD_TEACHER">
          <SessionConsumer />
        </SessionProvider>,
      );

      const logoutBtn = screen.getByTestId('btn-logout');
      await act(async () => {
        logoutBtn.click();
      });

      await waitFor(() => {
        expect(screen.getByTestId('status')).toHaveTextContent('UNAUTHENTICATED');
      });

      expect(logoutSpy).toHaveBeenCalled();
      expect(screen.getByTestId('is-authenticated')).toHaveTextContent('false');
      expect(mockPush).toHaveBeenCalledWith('/login');
    });
  });

  describe('Multi-Tenancy & Institution Switching', () => {
    it('switches institution context when user has authorized membership', async () => {
      const mockMe = {
        user: {
          id: 1,
          phone_number: '+8801711000001',
          name: 'মাওলানা রফিকুল ইসলাম',
          status: 'ACTIVE' as const,
          created_at: '2026-01-01T00:00:00Z',
        },
        memberships: [
          {
            id: 10,
            institution: 101,
            institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
            role: 'HEAD_TEACHER',
            status: 'ACTIVE' as const,
            is_primary: true,
            created_at: '2026-01-01T00:00:00Z',
          },
          {
            id: 20,
            institution: 202,
            institution_name: 'অগ্রণী সাইন্স কোচিং',
            role: 'COACHING_DIRECTOR',
            status: 'ACTIVE' as const,
            is_primary: false,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
      };

      vi.spyOn(authService, 'getMe').mockResolvedValue(mockMe);
      const permSpy = vi
        .spyOn(authService, 'getMyPermissions')
        .mockImplementation(async (instId) => {
          if (Number(instId) === 202) {
            return {
              institution_id: 202,
              institution_name: 'অগ্রণী সাইন্স কোচিং',
              institution_type: 'COACHING_CENTER',
              role: 'COACHING_DIRECTOR',
              permissions: ['batches:manage', 'coaching:reports'],
              plan: 'STANDARD',
              entitlements: [],
            };
          }
          return {
            institution_id: 101,
            institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
            institution_type: 'SCHOOL',
            role: 'HEAD_TEACHER',
            permissions: ['school:manage'],
            plan: 'STANDARD',
            entitlements: [],
          };
        });

      render(
        <SessionProvider autoRestoreSession={true}>
          <SessionConsumer />
        </SessionProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('institution-id')).toHaveTextContent('101');
      });

      const switchBtn = screen.getByTestId('btn-switch-inst');
      await act(async () => {
        switchBtn.click();
      });

      await waitFor(() => {
        expect(screen.getByTestId('institution-id')).toHaveTextContent('202');
      });

      expect(screen.getByTestId('current-role')).toHaveTextContent('COACHING_DIRECTOR');
      expect(screen.getByTestId('institution-type')).toHaveTextContent('COACHING_CENTER');
      expect(screen.getByTestId('permissions')).toHaveTextContent('batches:manage');
      expect(permSpy).toHaveBeenCalledWith('202');
    });

    it('rejects cross-tenant switching when user lacks membership in target institution', async () => {
      render(
        <SessionProvider autoRestoreSession={false} initialRole="HEAD_TEACHER">
          <SessionConsumer />
        </SessionProvider>,
      );

      const switchBtn = screen.getByTestId('btn-switch-inst');
      await act(async () => {
        switchBtn.click();
      });

      expect(screen.getByTestId('error-message')).toHaveTextContent(
        /do not have active membership/i,
      );
    });
  });

  describe('Route Permissions & Role Navigation Guards', () => {
    it('allows settings route for HEAD_TEACHER but blocks for STUDENT', async () => {
      render(
        <SessionProvider autoRestoreSession={false} initialRole="HEAD_TEACHER">
          <SessionConsumer />
        </SessionProvider>,
      );

      expect(screen.getByTestId('route-settings-allowed')).toHaveTextContent('true');
      expect(screen.getByTestId('route-students-allowed')).toHaveTextContent('true');

      const switchRoleBtn = screen.getByTestId('btn-switch-role');
      await act(async () => {
        switchRoleBtn.click();
      });

      expect(screen.getByTestId('current-role')).toHaveTextContent('STUDENT');
      expect(screen.getByTestId('route-settings-allowed')).toHaveTextContent('false');
      expect(screen.getByTestId('route-students-allowed')).toHaveTextContent('false');
    });
  });

  describe('ApiClient Session Expiry Interceptor Integration', () => {
    it('transitions session status to EXPIRED when ApiClient notifies session expired', async () => {
      render(
        <SessionProvider autoRestoreSession={false} initialRole="HEAD_TEACHER">
          <SessionConsumer />
        </SessionProvider>,
      );

      expect(screen.getByTestId('status')).toHaveTextContent('AUTHENTICATED');

      // Trigger session expired callback on apiClient
      act(() => {
        (apiClient as any).onSessionExpired?.();
      });

      expect(screen.getByTestId('status')).toHaveTextContent('EXPIRED');
      expect(screen.getByTestId('is-authenticated')).toHaveTextContent('false');
    });
  });
});
