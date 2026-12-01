/**
 * Amar School Canonical Authentication Service (M7.2 / OCE-79)
 * Integrates directly with versioned M3 platform APIs (/api/v1/auth/*).
 * Zero credentials or tokens stored in localStorage or sessionStorage.
 */

import { apiClient } from './client';
import { API_ENDPOINTS } from './endpoints';
import { tokenStore } from './token-store';
import {
  AuthMeResponse,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  LogoutResponse,
  OtpRequest,
  OtpRequestResponse,
  OtpStatusResponse,
  OtpVerifyRequest,
  OtpVerifyResponse,
  RegisterRequest,
  RegisterResponse,
  TokenRefreshResponse,
  UserPermissionsResponse,
} from './types';

let inFlightRefreshPromise: Promise<string | null> | null = null;

export const authService = {
  /**
   * Authenticate user with phone number and PIN (POST /api/v1/auth/login/)
   */
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>(API_ENDPOINTS.AUTH_LOGIN.path, credentials, {
      skipAuthRefresh: true,
    });

    // Save tokens in memory only (never localStorage or sessionStorage)
    tokenStore.setTokens(res.access_token, res.refresh_token);
    return res;
  },

  /**
   * Rotate and refresh access token (POST /api/v1/auth/refresh/)
   */
  async refreshToken(refreshToken?: string): Promise<TokenRefreshResponse> {
    const token = refreshToken || tokenStore.getRefreshToken() || undefined;
    const res = await apiClient.post<TokenRefreshResponse>(
      API_ENDPOINTS.AUTH_REFRESH.path,
      token ? { refresh_token: token } : {},
      { skipAuthRefresh: true },
    );

    tokenStore.setTokens(res.access_token, res.refresh_token);
    return res;
  },

  /**
   * Deduplicated silent token refresh handler for ApiClient interceptor
   */
  async silentRefreshToken(): Promise<string | null> {
    if (inFlightRefreshPromise) {
      return inFlightRefreshPromise;
    }

    inFlightRefreshPromise = (async () => {
      try {
        const res = await this.refreshToken();
        return res.access_token;
      } catch {
        tokenStore.clear();
        return null;
      } finally {
        inFlightRefreshPromise = null;
      }
    })();

    return inFlightRefreshPromise;
  },

  /**
   * Revoke active session credentials and clear cookies (POST /api/v1/auth/logout/)
   */
  async logout(options?: LogoutRequest): Promise<LogoutResponse> {
    try {
      const token = options?.refresh_token || tokenStore.getRefreshToken() || undefined;
      const res = await apiClient.post<LogoutResponse>(
        API_ENDPOINTS.AUTH_LOGOUT.path,
        {
          refresh_token: token,
          all_devices: options?.all_devices ?? false,
        },
        { skipAuthRefresh: true },
      );
      return res;
    } finally {
      tokenStore.clear();
    }
  },

  /**
   * Return authenticated user profile and active memberships (GET /api/v1/auth/me/)
   */
  async getMe(): Promise<AuthMeResponse> {
    return apiClient.get<AuthMeResponse>(API_ENDPOINTS.AUTH_ME.path);
  },

  /**
   * Retrieve effective role permissions and tenant entitlements (GET /api/v1/auth/me/permissions/)
   */
  async getMyPermissions(institutionId?: string | number): Promise<UserPermissionsResponse> {
    const params = institutionId ? { institution_id: String(institutionId) } : undefined;
    return apiClient.get<UserPermissionsResponse>(API_ENDPOINTS.AUTH_PERMISSIONS.path, {
      params,
      institutionId,
    });
  },

  /**
   * Request rate-limited SMS OTP challenge (POST /api/v1/auth/otp/request/)
   */
  async requestOtp(payload: OtpRequest): Promise<OtpRequestResponse> {
    return apiClient.post<OtpRequestResponse>(API_ENDPOINTS.AUTH_OTP_REQUEST.path, payload, {
      skipAuthRefresh: true,
    });
  },

  /**
   * Read safe OTP delivery and countdown status (GET /api/v1/auth/otp/status/)
   */
  async getOtpStatus(params: {
    challengeId: string;
    phoneNumber: string;
  }): Promise<OtpStatusResponse> {
    return apiClient.get<OtpStatusResponse>(API_ENDPOINTS.AUTH_OTP_STATUS.path, {
      params: {
        challenge_id: params.challengeId,
        phone_number: params.phoneNumber,
      },
      skipAuthRefresh: true,
    });
  },

  /**
   * Verify submitted OTP code and receive verification token (POST /api/v1/auth/otp/verify/)
   */
  async verifyOtp(payload: OtpVerifyRequest): Promise<OtpVerifyResponse> {
    return apiClient.post<OtpVerifyResponse>(API_ENDPOINTS.AUTH_OTP_VERIFY.path, payload, {
      skipAuthRefresh: true,
    });
  },

  /**
   * Register new user account verified via OTP token (POST /api/v1/auth/register/)
   */
  async register(payload: RegisterRequest): Promise<RegisterResponse> {
    return apiClient.post<RegisterResponse>(API_ENDPOINTS.AUTH_REGISTER.path, payload, {
      skipAuthRefresh: true,
    });
  },

  /**
   * Reset PIN using an OTP verification token (POST /api/v1/users/reset-pin/)
   */
  async resetPin(payload: {
    phone_number: string;
    new_pin: string;
    verification_token: string;
  }): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>(API_ENDPOINTS.USERS_RESET_PIN.path, payload, {
      skipAuthRefresh: true,
    });
  },
};

// Wire apiClient silent refresh to authService
apiClient.setOnTokenRefresh(() => authService.silentRefreshToken());
