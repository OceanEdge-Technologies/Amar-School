/**
 * Amar School Centralized Typed API Client (M7.1 / OCE-78)
 * Configurable base URL, cancellation, timeout management, retry with exponential backoff,
 * and structured response parsing.
 */

import { ApiError, isApiError } from './errors';
import { tokenStore } from './token-store';
import { ApiClientConfig, HttpMethod, RequestOptions } from './types';

export class ApiClient {
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private getAuthToken?: () => string | null | Promise<string | null>;
  private getTenantId?: () => string | null | Promise<string | null>;
  private getLocale?: () => 'bn' | 'en';
  private readonly fetchFn: typeof fetch;
  private readonly credentials?: RequestCredentials;
  private onTokenRefresh?: () => Promise<string | null>;
  private onSessionExpired?: () => void;

  constructor(config: ApiClientConfig = {}) {
    const envBase =
      typeof process !== 'undefined'
        ? process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL
        : undefined;
    this.baseUrl = (config.baseUrl || envBase || '/api/v1').replace(/\/+$/, '');
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 15000;
    this.maxRetries = config.maxRetries ?? 0;
    this.retryDelayMs = config.retryDelayMs ?? 500;
    this.getAuthToken = config.getAuthToken ?? (() => tokenStore.getAccessToken());
    this.getTenantId = config.getTenantId;
    this.getLocale = config.getLocale;
    this.credentials = config.credentials;
    this.onTokenRefresh = config.onTokenRefresh;
    this.onSessionExpired = config.onSessionExpired;
    this.fetchFn =
      config.fetch ??
      (typeof window !== 'undefined' ? window.fetch.bind(window) : globalThis.fetch);
  }

  /**
   * Configure in-memory token provider.
   */
  public setAuthTokenProvider(provider?: () => string | null | Promise<string | null>): void {
    this.getAuthToken = provider ?? (() => tokenStore.getAccessToken());
  }

  /**
   * Configure tenant / institution ID provider.
   */
  public setTenantIdProvider(provider?: () => string | null | Promise<string | null>): void {
    this.getTenantId = provider;
  }

  /**
   * Configure locale provider.
   */
  public setLocaleProvider(provider?: () => 'bn' | 'en'): void {
    this.getLocale = provider;
  }

  /**
   * Configure silent token refresh handler.
   */
  public setOnTokenRefresh(handler?: () => Promise<string | null>): void {
    this.onTokenRefresh = handler;
  }

  /**
   * Configure session expired callback.
   */
  public setOnSessionExpired(handler?: () => void): void {
    this.onSessionExpired = handler;
  }

  /**
   * Build complete URL with query parameters
   */
  public buildUrl(path: string, params?: RequestOptions['params']): string {
    let resolvedUrl: string;

    if (/^https?:\/\//i.test(path)) {
      resolvedUrl = path;
    } else {
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      if (cleanPath.startsWith('/api/v1')) {
        const rootBase = this.baseUrl.replace(/\/api\/v1$/, '');
        resolvedUrl = `${rootBase}${cleanPath}`;
      } else {
        resolvedUrl = `${this.baseUrl}${cleanPath}`;
      }
    }

    if (params && Object.keys(params).length > 0) {
      const url = new URL(resolvedUrl, 'http://localhost');
      for (const [key, val] of Object.entries(params)) {
        if (val === undefined || val === null) continue;
        if (Array.isArray(val)) {
          for (const item of val) {
            url.searchParams.append(key, String(item));
          }
        } else {
          url.searchParams.set(key, String(val));
        }
      }

      if (/^https?:\/\//i.test(resolvedUrl)) {
        return url.toString();
      }
      return `${url.pathname}${url.search}`;
    }

    return resolvedUrl;
  }

  /**
   * Determine whether an error is transient and retryable
   */
  private isRetryable(error: unknown): boolean {
    if (!isApiError(error)) return false;

    // Network errors and timeouts
    if (error.status === 0) return true;

    // Rate limited
    if (error.status === 429) return true;

    // Transient server errors (Bad Gateway, Service Unavailable, Gateway Timeout)
    if (error.status === 502 || error.status === 503 || error.status === 504) return true;

    return false;
  }

  /**
   * Sleep helper with jitter
   */
  private async delay(ms: number): Promise<void> {
    const jitter = Math.random() * 100;
    return new Promise((resolve) => setTimeout(resolve, ms + jitter));
  }

  /**
   * Primary HTTP request execution method
   */
  public async request<T>(
    path: string,
    method: HttpMethod,
    body?: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    const maxAttempts = (options.retries ?? this.maxRetries) + 1;
    let attempt = 0;
    let lastError: unknown;

    while (attempt < maxAttempts) {
      attempt++;
      try {
        return await this.executeSingleRequest<T>(path, method, body, options);
      } catch (err) {
        lastError = err;

        // Automatic 401 silent token refresh and single retry
        if (
          isApiError(err) &&
          err.status === 401 &&
          !options.skipAuthRefresh &&
          this.onTokenRefresh
        ) {
          try {
            const newToken = await this.onTokenRefresh();
            if (newToken) {
              return await this.executeSingleRequest<T>(path, method, body, {
                ...options,
                authToken: newToken,
                skipAuthRefresh: true,
              });
            }
          } catch (refreshErr) {
            this.onSessionExpired?.();
            throw refreshErr;
          }
          this.onSessionExpired?.();
        }

        if (attempt >= maxAttempts || !this.isRetryable(err)) {
          throw err;
        }

        let waitMs = (options.retryDelayMs ?? this.retryDelayMs) * Math.pow(2, attempt - 1);
        if (isApiError(err) && err.retryAfterSeconds) {
          waitMs = Math.max(waitMs, err.retryAfterSeconds * 1000);
        }

        await this.delay(waitMs);
      }
    }

    throw lastError;
  }

  /**
   * Single attempt execution with timeout and signal management
   */
  private async executeSingleRequest<T>(
    path: string,
    method: HttpMethod,
    body?: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const controller = new AbortController();
    let isTimeout = false;

    const timer = setTimeout(() => {
      isTimeout = true;
      controller.abort();
    }, timeoutMs);

    // Forward external signal if provided
    let cleanupSignalListener: (() => void) | undefined;
    if (options.signal) {
      if (options.signal.aborted) {
        clearTimeout(timer);
        throw ApiError.aborted();
      }
      const onAbort = () => controller.abort();
      options.signal.addEventListener('abort', onAbort);
      cleanupSignalListener = () => options.signal?.removeEventListener('abort', onAbort);
    }

    try {
      // Build Headers
      const headers = new Headers();
      headers.set('Accept', 'application/json');

      const locale = this.getLocale ? this.getLocale() : 'bn';
      headers.set(
        'Accept-Language',
        locale === 'bn' ? 'bn-BD, bn;q=0.9, en;q=0.8' : 'en-US, en;q=0.9, bn;q=0.8',
      );

      // Tenant / Institution ID
      let tenantId = options.institutionId;
      if (tenantId === undefined && this.getTenantId) {
        tenantId = await this.getTenantId();
      }
      if (tenantId !== null && tenantId !== undefined) {
        headers.set('X-Institution-ID', String(tenantId));
      }

      // Auth Token
      let token = options.authToken;
      if (token === undefined && this.getAuthToken) {
        token = await this.getAuthToken();
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      // Custom headers
      if (options.headers) {
        for (const [key, val] of Object.entries(options.headers)) {
          headers.set(key, val);
        }
      }

      // Serialize body
      let requestBody: BodyInit | undefined;
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
      const isBlob = typeof Blob !== 'undefined' && body instanceof Blob;

      if (body !== undefined && body !== null) {
        if (isFormData || isBlob) {
          requestBody = body as BodyInit;
        } else if (typeof body === 'string') {
          requestBody = body;
          if (!headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json');
          }
        } else {
          requestBody = JSON.stringify(body);
          if (!headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json');
          }
        }
      }

      const url = this.buildUrl(path, options.params);

      let response: Response;
      try {
        response = await this.fetchFn(url, {
          method,
          headers,
          body: requestBody,
          signal: controller.signal,
          credentials: options.credentials ?? this.credentials ?? 'same-origin',
        });
      } catch (fetchErr: unknown) {
        if (isTimeout) {
          throw ApiError.timeout(timeoutMs);
        }
        if (controller.signal.aborted) {
          if (options.signal?.aborted) {
            throw ApiError.aborted();
          }
          throw ApiError.timeout(timeoutMs);
        }
        throw ApiError.fromNetworkError(
          fetchErr instanceof Error ? fetchErr : new Error(String(fetchErr)),
        );
      }

      // Handle 204 No Content
      if (response.status === 204) {
        return undefined as unknown as T;
      }

      // Parse payload
      let payload: unknown;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
      } else {
        try {
          payload = await response.text();
        } catch {
          payload = null;
        }
      }

      if (!response.ok) {
        throw ApiError.fromResponse(response, payload);
      }

      return payload as T;
    } finally {
      clearTimeout(timer);
      if (cleanupSignalListener) {
        cleanupSignalListener();
      }
    }
  }

  // ============================================================================
  // Convenience HTTP Methods
  // ============================================================================

  public get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'GET', undefined, options);
  }

  public post<T>(path: string, data?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'POST', data, options);
  }

  public put<T>(path: string, data?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'PUT', data, options);
  }

  public patch<T>(path: string, data?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'PATCH', data, options);
  }

  public delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'DELETE', undefined, options);
  }
}

// Canonical singleton instance
export const apiClient = new ApiClient();
