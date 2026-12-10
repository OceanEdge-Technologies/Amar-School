/**
 * Amar School API Error Handling & Localization Infrastructure (M7.1 / OCE-78)
 * Standardized error classes, parsing, and bilingual user messaging (Bangla-first).
 */

import { toBengaliNumeral } from '../utils';
import { ApiErrorEnvelope } from './types';

// ============================================================================
// Standard Error Codes
// ============================================================================

export const API_ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  SERVER_ERROR: 'SERVER_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT',
  ABORTED: 'ABORTED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  ACCOUNT_PENDING: 'ACCOUNT_PENDING',
  ACCOUNT_INACTIVE: 'ACCOUNT_INACTIVE',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES] | string;

// ============================================================================
// Default Bilingual Error Messages (Bangla first, English secondary)
// ============================================================================

export const DEFAULT_ERROR_MESSAGES: Record<string, { bn: string; en: string }> = {
  [API_ERROR_CODES.VALIDATION_ERROR]: {
    bn: 'প্রদত্ত তথ্যে কিছু ত্রুটি রয়েছে। দয়া করে সংশোধন করুন।',
    en: 'There are errors in the submitted data. Please correct them.',
  },
  [API_ERROR_CODES.UNAUTHORIZED]: {
    bn: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। দয়া করে পুনরায় লগইন করুন।',
    en: 'Your session has expired. Please log in again.',
  },
  [API_ERROR_CODES.TOKEN_EXPIRED]: {
    bn: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। দয়া করে পুনরায় লগইন করুন।',
    en: 'Your access token has expired. Please log in again.',
  },
  [API_ERROR_CODES.TOKEN_INVALID]: {
    bn: 'অবৈধ লগইন সেশন। দয়া করে পুনরায় সাইন ইন করুন।',
    en: 'Invalid session token. Please sign in again.',
  },
  [API_ERROR_CODES.PERMISSION_DENIED]: {
    bn: 'এই কাজটি করার প্রয়োজনীয় অনুমতি আপনার নেই।',
    en: 'You do not have permission to perform this action.',
  },
  [API_ERROR_CODES.ACCOUNT_PENDING]: {
    bn: 'আপনার অ্যাকাউন্টটি অনুমোদনের অপেক্ষায় রয়েছে। অনুমোদিত হলে অ্যাক্সেস পাবেন।',
    en: 'Your account is pending institution approval.',
  },
  [API_ERROR_CODES.ACCOUNT_INACTIVE]: {
    bn: 'আপনার অ্যাকাউন্টটি বর্তমানে নিষ্ক্রিয় বা স্থগিত রয়েছে।',
    en: 'Your account is currently inactive or suspended.',
  },
  [API_ERROR_CODES.INVALID_CREDENTIALS]: {
    bn: 'মোবাইল নম্বর অথবা পিন সঠিক নয়। পুনরায় চেষ্টা করুন।',
    en: 'Invalid mobile number or PIN. Please try again.',
  },
  [API_ERROR_CODES.NOT_FOUND]: {
    bn: 'অনুরোধকৃত তথ্যটি সার্ভারে খুঁজে পাওয়া যায়নি।',
    en: 'The requested resource was not found.',
  },
  [API_ERROR_CODES.CONFLICT]: {
    bn: 'তথ্যের বিরোধ দেখা দিয়েছে। পৃষ্ঠাটি রিফ্রেশ করে আবার চেষ্টা করুন।',
    en: 'A conflict occurred with the existing data. Please refresh and try again.',
  },
  [API_ERROR_CODES.RATE_LIMITED]: {
    bn: 'অতিরিক্ত অনুরোধ করা হয়েছে। কিছুক্ষণ অপেক্ষা করে পুনরায় চেষ্টা করুন।',
    en: 'Too many requests. Please wait a moment and try again.',
  },
  [API_ERROR_CODES.ACCOUNT_LOCKED]: {
    bn: 'একাধিক ভুল পিনের কারণে অ্যাকাউন্ট সাময়িকভাবে লক করা হয়েছে। পরে চেষ্টা করুন।',
    en: 'Account temporarily locked due to consecutive failed attempts.',
  },
  [API_ERROR_CODES.SERVER_ERROR]: {
    bn: 'সার্ভারে একটি সাময়িক সমস্যা হয়েছে। দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
    en: 'A server error occurred. Please try again shortly.',
  },
  [API_ERROR_CODES.NETWORK_ERROR]: {
    bn: 'ইন্টারনেট সংযোগ বিচ্ছিন্ন অথবা সার্ভারে যোগাযোগ করা সম্ভব হচ্ছে না।',
    en: 'Network connection error. Unable to reach the server.',
  },
  [API_ERROR_CODES.TIMEOUT]: {
    bn: 'অনুরোধের সময়সীমা পার হয়ে গেছে। আপনার ইন্টারনেট চেক করে আবার চেষ্টা করুন।',
    en: 'Request timed out. Please check your connection and try again.',
  },
  [API_ERROR_CODES.ABORTED]: {
    bn: 'অনুরোধটি বাতিল করা হয়েছে।',
    en: 'The request was canceled.',
  },
  [API_ERROR_CODES.UNKNOWN_ERROR]: {
    bn: 'একটি অপ্রত্যাশিত ত্রুটি ঘটেছে। দয়া করে আবার চেষ্টা করুন।',
    en: 'An unexpected error occurred. Please try again.',
  },
};

// ============================================================================
// Canonical ApiError Class
// ============================================================================

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly details: Record<string, string[]>;
  public readonly traceId: string | null;
  public readonly retryAfterSeconds?: number;
  public readonly userMessage: { bn: string; en: string };

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    details?: Record<string, string[]>;
    traceId?: string | null;
    retryAfterSeconds?: number;
    userMessage?: { bn: string; en: string };
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details || {};
    this.traceId = params.traceId || null;
    this.retryAfterSeconds = params.retryAfterSeconds;

    // Resolve bilingual user-friendly messages
    if (params.userMessage) {
      this.userMessage = params.userMessage;
    } else if (DEFAULT_ERROR_MESSAGES[this.code]) {
      this.userMessage = DEFAULT_ERROR_MESSAGES[this.code];
    } else {
      this.userMessage = {
        bn: DEFAULT_ERROR_MESSAGES[API_ERROR_CODES.UNKNOWN_ERROR].bn,
        en: params.message || DEFAULT_ERROR_MESSAGES[API_ERROR_CODES.UNKNOWN_ERROR].en,
      };
    }
  }

  /**
   * Get localized message based on active locale (default: 'bn')
   */
  public getUserMessage(locale: 'bn' | 'en' = 'bn'): string {
    return this.userMessage[locale] || this.userMessage.bn || this.message;
  }

  /**
   * Parse structured error from HTTP Response and body
   */
  public static fromResponse(response: Response, payload?: unknown): ApiError {
    const status = response.status;
    const traceId =
      response.headers.get('x-request-id') || response.headers.get('x-trace-id') || null;

    let retryAfterSeconds: number | undefined;
    const retryHeader = response.headers.get('retry-after');
    if (retryHeader) {
      const parsed = parseInt(retryHeader, 10);
      if (!isNaN(parsed) && parsed > 0) {
        retryAfterSeconds = parsed;
      }
    }

    let code: ApiErrorCode = API_ERROR_CODES.UNKNOWN_ERROR;
    let message = `Request failed with status ${status}`;
    const details: Record<string, string[]> = {};
    let customUserMessage: { bn: string; en: string } | undefined;

    // Parse DRF / project payload
    if (payload && typeof payload === 'object') {
      const p = payload as ApiErrorEnvelope;

      // 1. Nested { error: { code, message, details } }
      if (p.error && typeof p.error === 'object' && !Array.isArray(p.error)) {
        const errObj = p.error as {
          code?: string;
          message?: string;
          details?: Record<string, string[]>;
        };
        if (errObj.code) code = errObj.code;
        if (errObj.message) message = errObj.message;
        if (errObj.details) Object.assign(details, errObj.details);
      } else if (typeof p.error === 'string') {
        message = p.error;
      } else if (Array.isArray(p.error)) {
        message = p.error.join(', ');
      }

      // 2. Direct code / detail / message
      if (p.code && code === API_ERROR_CODES.UNKNOWN_ERROR) code = p.code;
      if (p.detail && message.startsWith('Request failed')) message = p.detail;
      if (p.message && message.startsWith('Request failed')) message = p.message;

      // 3. DRF field validation errors: { [field]: string[] | string } or { details: { [field]: string[] | string } }
      const rawDetails = (p as { details?: unknown }).details;
      if (rawDetails && typeof rawDetails === 'object' && !Array.isArray(rawDetails)) {
        for (const [key, value] of Object.entries(rawDetails as Record<string, unknown>)) {
          if (Array.isArray(value)) {
            details[key] = value.map((v) => String(v));
          } else if (typeof value === 'string') {
            details[key] = [value];
          }
        }
      }

      for (const [key, value] of Object.entries(p)) {
        if (
          ['error', 'details', 'code', 'message', 'detail', 'success', 'timestamp'].includes(key)
        ) {
          continue;
        }

        if (Array.isArray(value)) {
          details[key] = value.map((v) => String(v));
        } else if (typeof value === 'string') {
          details[key] = [value];
        }
      }

      if (Object.keys(details).length > 0 && code === API_ERROR_CODES.UNKNOWN_ERROR) {
        code = API_ERROR_CODES.VALIDATION_ERROR;
      }
    }

    // Map status code fallbacks
    if (code === API_ERROR_CODES.UNKNOWN_ERROR) {
      switch (status) {
        case 400:
          code = API_ERROR_CODES.VALIDATION_ERROR;
          break;
        case 401:
          code = API_ERROR_CODES.UNAUTHORIZED;
          break;
        case 403:
          code = API_ERROR_CODES.PERMISSION_DENIED;
          break;
        case 404:
          code = API_ERROR_CODES.NOT_FOUND;
          break;
        case 409:
          code = API_ERROR_CODES.CONFLICT;
          break;
        case 422:
          code = API_ERROR_CODES.VALIDATION_ERROR;
          break;
        case 429:
          code = API_ERROR_CODES.RATE_LIMITED;
          break;
        case 500:
        case 502:
        case 503:
        case 504:
          code = API_ERROR_CODES.SERVER_ERROR;
          break;
      }
    }

    return new ApiError({
      status,
      code,
      message,
      details,
      traceId,
      retryAfterSeconds,
      userMessage: customUserMessage,
    });
  }

  /**
   * Factory for network connectivity / offline failures
   */
  public static fromNetworkError(error: Error): ApiError {
    return new ApiError({
      status: 0,
      code: API_ERROR_CODES.NETWORK_ERROR,
      message: error.message || 'Network connection error',
    });
  }

  /**
   * Factory for request timeouts
   */
  public static timeout(timeoutMs: number): ApiError {
    const seconds = Math.round(timeoutMs / 1000);
    const bnSeconds = toBengaliNumeral(seconds);
    return new ApiError({
      status: 0,
      code: API_ERROR_CODES.TIMEOUT,
      message: `Request timed out after ${seconds}s`,
      userMessage: {
        bn: `অনুরোধের সময়সীমা (${bnSeconds} সেকেন্ড) পার হয়ে গেছে। দয়া করে আবার চেষ্টা করুন।`,
        en: `Request timed out after ${seconds} seconds. Please try again.`,
      },
    });
  }

  /**
   * Factory for client cancellations
   */
  public static aborted(): ApiError {
    return new ApiError({
      status: 0,
      code: API_ERROR_CODES.ABORTED,
      message: 'Request was aborted',
    });
  }

  /**
   * Factory for 400 Bad Request
   */
  public static badRequest(
    message = 'Bad Request',
    code: string = API_ERROR_CODES.VALIDATION_ERROR,
    details?: Record<string, string[]>,
  ): ApiError {
    return new ApiError({
      status: 400,
      code,
      message,
      details,
    });
  }

  /**
   * Factory for 401 Unauthorized
   */
  public static unauthorized(
    message = 'Authentication required',
    code: string = API_ERROR_CODES.UNAUTHORIZED,
  ): ApiError {
    return new ApiError({
      status: 401,
      code,
      message,
    });
  }

  /**
   * Factory for 403 Forbidden
   */
  public static forbidden(
    message = 'Permission denied',
    code: string = API_ERROR_CODES.PERMISSION_DENIED,
  ): ApiError {
    return new ApiError({
      status: 403,
      code,
      message,
    });
  }
}

// ============================================================================
// Type Guards & Utility Functions
// ============================================================================

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/**
 * Return the most specific user-facing message for an API failure.
 *
 * DRF field errors arrive in ``details`` while ``message`` stays generic
 * ("Request failed with status 409"). Prefer the concrete field messages so
 * duplicate links or timetable conflicts explain what actually went wrong.
 */
export function getApiErrorMessage(
  error: unknown,
  locale: 'bn' | 'en' = 'bn',
  fallback = '',
): string {
  if (isApiError(error)) {
    const details = error.details as unknown as Record<string, unknown>;
    const fieldMessages = Object.values(details)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value): value is string => typeof value === 'string' && value.length > 0);
    if (fieldMessages.length > 0) {
      return fieldMessages.join(' ');
    }
    const isTransportFailure =
      error.code === API_ERROR_CODES.NETWORK_ERROR ||
      error.code === API_ERROR_CODES.TIMEOUT ||
      error.code === API_ERROR_CODES.ABORTED;
    if (
      !isTransportFailure &&
      error.message &&
      !error.message.startsWith('Request failed with status')
    ) {
      return error.message;
    }
    return error.getUserMessage(locale) || error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function isAuthError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return (
    error.status === 401 ||
    error.code === API_ERROR_CODES.UNAUTHORIZED ||
    error.code === API_ERROR_CODES.TOKEN_EXPIRED ||
    error.code === API_ERROR_CODES.TOKEN_INVALID
  );
}

export function isPermissionDeniedError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return (
    error.status === 403 ||
    error.code === API_ERROR_CODES.PERMISSION_DENIED ||
    error.code === API_ERROR_CODES.ACCOUNT_PENDING ||
    error.code === API_ERROR_CODES.ACCOUNT_INACTIVE
  );
}

export function isValidationError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return (
    error.status === 400 ||
    error.status === 422 ||
    error.code === API_ERROR_CODES.VALIDATION_ERROR ||
    Object.keys(error.details).length > 0
  );
}

export function isRateLimitError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return (
    error.status === 429 ||
    error.code === API_ERROR_CODES.RATE_LIMITED ||
    error.code === API_ERROR_CODES.ACCOUNT_LOCKED
  );
}

export function isConflictError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return error.status === 409 || error.code === API_ERROR_CODES.CONFLICT;
}

export function isNotFoundError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return error.status === 404 || error.code === API_ERROR_CODES.NOT_FOUND;
}

export function isNetworkError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return error.status === 0 || error.code === API_ERROR_CODES.NETWORK_ERROR;
}

export function isServerError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return error.status >= 500 || error.code === API_ERROR_CODES.SERVER_ERROR;
}
