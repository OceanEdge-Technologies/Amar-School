/**
 * Unit & Contract Tests for Amar School Authentication Service (M7.2 / OCE-79)
 * Tests login, OTP challenges, token refresh, logout, session queries, and in-memory token safety.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authService } from '@/lib/api/auth-service';
import { apiClient } from '@/lib/api/client';
import { tokenStore } from '@/lib/api/token-store';
import { ApiError } from '@/lib/api/errors';

describe('Authentication Service & Token Lifecycle (OCE-79)', () => {
  beforeEach(() => {
    tokenStore.clear();
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  describe('In-Memory Token Safety Invariant', () => {
    it('never writes credentials, access tokens, or refresh tokens to localStorage or sessionStorage', () => {
      tokenStore.setTokens('mock-access-token-123', 'mock-refresh-token-456');

      expect(tokenStore.getAccessToken()).toBe('mock-access-token-123');
      expect(tokenStore.getRefreshToken()).toBe('mock-refresh-token-456');

      // Security Invariant: localStorage and sessionStorage must have ZERO tokens
      expect(localStorage.getItem('access_token')).toBeNull();
      expect(localStorage.getItem('refresh_token')).toBeNull();
      expect(sessionStorage.getItem('access_token')).toBeNull();
      expect(sessionStorage.getItem('refresh_token')).toBeNull();
    });

    it('notifies subscribers when tokens change or clear', () => {
      const listener = vi.fn();
      const unsubscribe = tokenStore.subscribe(listener);

      tokenStore.setAccessToken('new-token');
      expect(listener).toHaveBeenCalledWith('new-token');

      tokenStore.clear();
      expect(listener).toHaveBeenCalledWith(null);

      unsubscribe();
      tokenStore.setAccessToken('ignored');
      expect(listener).toHaveBeenCalledTimes(2);
    });
  });

  describe('authService.login', () => {
    it('authenticates user and stores tokens in memory only', async () => {
      const mockResponse = {
        access_token: 'jwt-access-abc',
        refresh_token: 'jwt-refresh-xyz',
        token_type: 'Bearer',
        expires_in: 900,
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

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse);

      const result = await authService.login({
        phone_number: '01711000001',
        pin: '123456',
      });

      expect(postSpy).toHaveBeenCalledWith(
        '/auth/login/',
        { phone_number: '01711000001', pin: '123456' },
        { skipAuthRefresh: true },
      );
      expect(result.access_token).toBe('jwt-access-abc');
      expect(tokenStore.getAccessToken()).toBe('jwt-access-abc');
      expect(tokenStore.getRefreshToken()).toBe('jwt-refresh-xyz');
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
    });

    it('propagates API error when credentials are invalid', async () => {
      vi.spyOn(apiClient, 'post').mockRejectedValue(
        ApiError.badRequest('Invalid mobile number or PIN.', 'INVALID_CREDENTIALS'),
      );

      await expect(
        authService.login({ phone_number: '01711000001', pin: '000000' }),
      ).rejects.toThrow();

      expect(tokenStore.getAccessToken()).toBeNull();
    });
  });

  describe('authService.refreshToken & Silent Refresh Deduplication', () => {
    it('rotates refresh token and updates in-memory access token', async () => {
      tokenStore.setTokens('expired-access', 'valid-refresh-token');

      const mockRefreshRes = {
        access_token: 'new-rotated-access-token',
        refresh_token: 'new-rotated-refresh-token',
        token_type: 'Bearer',
        expires_in: 900,
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockRefreshRes);

      const res = await authService.refreshToken();

      expect(postSpy).toHaveBeenCalledWith(
        '/auth/refresh/',
        { refresh_token: 'valid-refresh-token' },
        { skipAuthRefresh: true },
      );
      expect(res.access_token).toBe('new-rotated-access-token');
      expect(tokenStore.getAccessToken()).toBe('new-rotated-access-token');
      expect(tokenStore.getRefreshToken()).toBe('new-rotated-refresh-token');
    });

    it('deduplicates simultaneous silent refresh calls into a single network request', async () => {
      tokenStore.setTokens('expired-access', 'valid-refresh-token');

      let resolveNetwork: (val: any) => void;
      const delayedPromise = new Promise((resolve) => {
        resolveNetwork = resolve;
      });

      const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(() => delayedPromise as any);

      // Trigger 3 concurrent silent refresh requests
      const p1 = authService.silentRefreshToken();
      const p2 = authService.silentRefreshToken();
      const p3 = authService.silentRefreshToken();

      resolveNetwork!({
        access_token: 'single-deduped-token',
        refresh_token: 'single-deduped-refresh',
        token_type: 'Bearer',
        expires_in: 900,
      });

      const [r1, r2, r3] = await Promise.all([p1, p2, p3]);

      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(r1).toBe('single-deduped-token');
      expect(r2).toBe('single-deduped-token');
      expect(r3).toBe('single-deduped-token');
      expect(tokenStore.getAccessToken()).toBe('single-deduped-token');
    });

    it('clears token store when silent refresh fails (revoked/replayed)', async () => {
      tokenStore.setTokens('stale-access', 'revoked-refresh');

      vi.spyOn(apiClient, 'post').mockRejectedValue(
        ApiError.unauthorized('Token replay detected.', 'TOKEN_REPLAY_DETECTED'),
      );

      const result = await authService.silentRefreshToken();

      expect(result).toBeNull();
      expect(tokenStore.getAccessToken()).toBeNull();
      expect(tokenStore.getRefreshToken()).toBeNull();
    });
  });

  describe('authService.logout', () => {
    it('revokes session on backend and clears in-memory tokens', async () => {
      tokenStore.setTokens('active-access', 'active-refresh');

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
        detail: 'Logged out successfully.',
      });

      const res = await authService.logout({ all_devices: true });

      expect(postSpy).toHaveBeenCalledWith(
        '/auth/logout/',
        { refresh_token: 'active-refresh', all_devices: true },
        { skipAuthRefresh: true },
      );
      expect(res.detail).toBe('Logged out successfully.');
      expect(tokenStore.getAccessToken()).toBeNull();
      expect(tokenStore.getRefreshToken()).toBeNull();
    });
  });

  describe('authService.getMe & getMyPermissions', () => {
    it('fetches authenticated profile and memberships', async () => {
      const mockMe = {
        user: {
          id: 5,
          phone_number: '+8801711000005',
          name: 'বিল্লাল হোসেন',
          status: 'ACTIVE' as const,
          created_at: '2026-01-01T00:00:00Z',
        },
        memberships: [
          {
            id: 20,
            institution: 101,
            role: 'AUTHORIZED_STAFF',
            status: 'ACTIVE' as const,
            is_primary: true,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
      };

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockMe);

      const result = await authService.getMe();

      expect(getSpy).toHaveBeenCalledWith('/auth/me/');
      expect(result.user.name).toBe('বিল্লাল হোসেন');
      expect(result.memberships).toHaveLength(1);
    });

    it('fetches permissions with institution tenant context', async () => {
      const mockPermissions = {
        institution_id: 101,
        institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
        institution_type: 'SCHOOL' as const,
        role: 'HEAD_TEACHER',
        permissions: ['academic:manage', 'attendance:read', 'reports:view'],
        plan: 'STANDARD',
        entitlements: ['attendance:read'],
      };

      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockPermissions);

      const result = await authService.getMyPermissions(101);

      expect(getSpy).toHaveBeenCalledWith('/auth/me/permissions/', {
        params: { institution_id: '101' },
        institutionId: 101,
      });
      expect(result.permissions).toContain('academic:manage');
      expect(result.institution_type).toBe('SCHOOL');
    });
  });

  describe('authService OTP & Registration flows', () => {
    it('requests OTP challenge with rate limit and cooldown parameters', async () => {
      const mockOtpResponse = {
        success: true,
        message: 'Verification code sent successfully.',
        data: {
          challenge_id: 'ch-uuid-123',
          phone_number: '+8801711000001',
          purpose: 'LOGIN',
          expires_in_seconds: 300,
          resend_cooldown_seconds: 60,
        },
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockOtpResponse);

      const result = await authService.requestOtp({
        phone_number: '01711000001',
        purpose: 'LOGIN',
      });

      expect(postSpy).toHaveBeenCalledWith(
        '/auth/otp/request/',
        { phone_number: '01711000001', purpose: 'LOGIN' },
        { skipAuthRefresh: true },
      );
      expect(result.data.challenge_id).toBe('ch-uuid-123');
      expect(result.data.resend_cooldown_seconds).toBe(60);
    });

    it('verifies submitted OTP and receives single-use verification token', async () => {
      const mockVerifyResponse = {
        success: true,
        message: 'Phone number verified successfully.',
        data: {
          challenge_id: 'ch-uuid-123',
          verified: true,
          verification_token: 'vtoken-single-use-789',
        },
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockVerifyResponse);

      const result = await authService.verifyOtp({
        phone_number: '01711000001',
        otp_code: '123456',
        purpose: 'REGISTRATION',
        challenge_id: 'ch-uuid-123',
      });

      expect(postSpy).toHaveBeenCalledWith(
        '/auth/otp/verify/',
        {
          phone_number: '01711000001',
          otp_code: '123456',
          purpose: 'REGISTRATION',
          challenge_id: 'ch-uuid-123',
        },
        { skipAuthRefresh: true },
      );
      expect(result.data?.verification_token).toBe('vtoken-single-use-789');
    });

    it('submits registration verified via OTP token and creates pending membership', async () => {
      const mockRegResponse = {
        user: {
          id: 42,
          phone_number: '+8801711000042',
          name: 'নতুন শিক্ষক',
          status: 'PENDING' as const,
          created_at: '2026-01-01T00:00:00Z',
        },
        membership: {
          id: 55,
          institution: 101,
          role: 'TEACHER',
          status: 'PENDING' as const,
          is_primary: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      };

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockRegResponse);

      const result = await authService.register({
        phone_number: '01711000042',
        pin: '123456',
        name: 'নতুন শিক্ষক',
        role: 'TEACHER',
        institution_id: 101,
        verification_token: 'vtoken-single-use-789',
      });

      expect(postSpy).toHaveBeenCalledWith(
        '/auth/register/',
        {
          phone_number: '01711000042',
          pin: '123456',
          name: 'নতুন শিক্ষক',
          role: 'TEACHER',
          institution_id: 101,
          verification_token: 'vtoken-single-use-789',
        },
        { skipAuthRefresh: true },
      );
      expect(result.user.status).toBe('PENDING');
      expect(result.membership?.status).toBe('PENDING');
    });
  });
});
