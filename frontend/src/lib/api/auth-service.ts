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
    if (payload.logo instanceof File) {
      const formData = new FormData();
      formData.append('phone_number', payload.phone_number);
      formData.append('name', payload.name);
      if (payload.name_bn) formData.append('name_bn', payload.name_bn);
      if (payload.name_en) formData.append('name_en', payload.name_en);
      formData.append('pin', payload.pin);
      if (payload.role) formData.append('role', payload.role);
      if (payload.mode) formData.append('mode', payload.mode);
      if (payload.institution_code) formData.append('institution_code', payload.institution_code);
      if (payload.institution_name) formData.append('institution_name', payload.institution_name);
      if (payload.institution_type) formData.append('institution_type', payload.institution_type);
      if (payload.institution_id !== undefined) {
        formData.append('institution_id', String(payload.institution_id));
      }
      if (payload.eiin_or_reg_no) formData.append('eiin_or_reg_no', payload.eiin_or_reg_no);
      if (payload.contact_phone) formData.append('contact_phone', payload.contact_phone);
      if (payload.contact_email) formData.append('contact_email', payload.contact_email);
      if (payload.address) formData.append('address', payload.address);
      if (payload.plan_id) formData.append('plan_id', payload.plan_id);
      if (payload.plan_code) formData.append('plan_code', payload.plan_code);
      if (payload.verification_token) {
        formData.append('verification_token', payload.verification_token);
      }
      if (payload.otp_code) formData.append('otp_code', payload.otp_code);
      if (payload.challenge_id) formData.append('challenge_id', payload.challenge_id);
      formData.append('logo', payload.logo);
      return apiClient.post<RegisterResponse>(API_ENDPOINTS.AUTH_REGISTER.path, formData, {
        skipAuthRefresh: true,
      });
    }

    const { logo: _unusedLogo, ...jsonPayload } = payload;
    return apiClient.post<RegisterResponse>(API_ENDPOINTS.AUTH_REGISTER.path, jsonPayload, {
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
