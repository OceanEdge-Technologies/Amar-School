import { describe, expect, it, vi } from 'vitest';
import { ApiClient } from '../../lib/api/client';
import { ApiError } from '../../lib/api/errors';

describe('ApiClient (M7.1 / OCE-78)', () => {
  it('builds canonical URLs with query parameters correctly', () => {
    const client = new ApiClient({ baseUrl: '/api/v1' });

    expect(client.buildUrl('/classes/')).toBe('/api/v1/classes/');
    expect(client.buildUrl('classes/')).toBe('/api/v1/classes/');
    expect(client.buildUrl('/api/v1/academic-years/')).toBe('/api/v1/academic-years/');

    const urlWithParams = client.buildUrl('/students/', {
      page: 2,
      active: true,
      class_id: 'cls-123',
      roles: ['TEACHER', 'STAFF'],
      empty: null,
    });
    expect(urlWithParams).toBe(
      '/api/v1/students/?page=2&active=true&class_id=cls-123&roles=TEACHER&roles=STAFF',
    );
  });

  it('prefers NEXT_PUBLIC_API_BASE_URL and falls back to NEXT_PUBLIC_API_URL', () => {
    const originalBase = process.env.NEXT_PUBLIC_API_BASE_URL;
    const originalLegacy = process.env.NEXT_PUBLIC_API_URL;
    try {
      process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.example.com/api/v1';
      process.env.NEXT_PUBLIC_API_URL = 'https://legacy.example.com/api/v1';
      expect(new ApiClient().buildUrl('/classes/')).toBe('https://api.example.com/api/v1/classes/');

      delete process.env.NEXT_PUBLIC_API_BASE_URL;
      expect(new ApiClient().buildUrl('/classes/')).toBe(
        'https://legacy.example.com/api/v1/classes/',
      );
    } finally {
      if (originalBase === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
      else process.env.NEXT_PUBLIC_API_BASE_URL = originalBase;
      if (originalLegacy === undefined) delete process.env.NEXT_PUBLIC_API_URL;
      else process.env.NEXT_PUBLIC_API_URL = originalLegacy;
    }
  });

  it('preserves external absolute URLs in buildUrl', () => {
    const client = new ApiClient({ baseUrl: '/api/v1' });
    expect(client.buildUrl('https://custom.backend.internal/api/v1/health')).toBe(
      'https://custom.backend.internal/api/v1/health',
    );
  });

  it('performs successful GET request and parses JSON response', async () => {
    const mockData = { id: 'ay-2026', name: 'Academic Year 2026-2027', is_active: true };
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(mockData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new ApiClient({ baseUrl: '/api/v1', fetch: mockFetch });
    const result = await client.get<typeof mockData>('/academic-years/ay-2026/');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('/api/v1/academic-years/ay-2026/');
    expect(init.method).toBe('GET');
    expect(init.headers.get('Accept')).toBe('application/json');
    expect(result).toEqual(mockData);
  });

  it('performs POST request sending JSON body and content headers', async () => {
    const payload = { phone_number: '+8801712345678', pin: '123456' };
    const mockResponse = { access_token: 'fake-jwt-token', token_type: 'Bearer' };

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(mockResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new ApiClient({ baseUrl: '/api/v1', fetch: mockFetch });
    const result = await client.post('/auth/login/', payload);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, init] = mockFetch.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(init.body as string)).toEqual(payload);
    expect(result).toEqual(mockResponse);
  });

  it('injects tenant X-Institution-ID and Authorization Bearer headers', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new ApiClient({
      baseUrl: '/api/v1',
      getAuthToken: () => 'static-access-token',
      getTenantId: () => 'inst-dhaka-college',
      getLocale: () => 'bn',
      fetch: mockFetch,
    });

    await client.get('/classes/');

    const [, init] = mockFetch.mock.calls[0];
    expect(init.headers.get('X-Institution-ID')).toBe('inst-dhaka-college');
    expect(init.headers.get('Authorization')).toBe('Bearer static-access-token');
    expect(init.headers.get('Accept-Language')).toContain('bn-BD');
  });

  it('handles 204 No Content without error or JSON parse failure', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 204,
      }),
    );

    const client = new ApiClient({ baseUrl: '/api/v1', fetch: mockFetch });
    const result = await client.delete('/classes/cls-123/');

    expect(result).toBeUndefined();
  });

  it('throws ApiError with structured details on HTTP 400 Bad Request', async () => {
    const errorBody = {
      phone_number: ['Enter a valid Bangladeshi mobile number.'],
      pin: ['PIN must be exactly 6 digits.'],
    };

    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify(errorBody), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const client = new ApiClient({ baseUrl: '/api/v1', fetch: mockFetch });

    await expect(client.post('/auth/register/', {})).rejects.toThrow(ApiError);

    try {
      await client.post('/auth/register/', {});
    } catch (err: any) {
      expect(err).toBeInstanceOf(ApiError);
      expect(err.status).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
      expect(err.details.phone_number).toContain('Enter a valid Bangladeshi mobile number.');
      expect(err.details.pin).toContain('PIN must be exactly 6 digits.');
      expect(err.getUserMessage('bn')).toBe('প্রদত্ত তথ্যে কিছু ত্রুটি রয়েছে। দয়া করে সংশোধন করুন।');
    }
  });

  it('aborts and throws ApiError.timeout when request exceeds timeoutMs', async () => {
    const mockFetch = vi.fn().mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          reject(new DOMException('The user aborted a request.', 'AbortError'));
        });
      });
    });

    const client = new ApiClient({ baseUrl: '/api/v1', fetch: mockFetch });

    await expect(client.get('/slow-endpoint/', { timeoutMs: 50 })).rejects.toMatchObject({
      code: 'TIMEOUT',
      status: 0,
    });
  });

  it('respects caller-provided AbortSignal cancellation', async () => {
    const mockFetch = vi.fn().mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          reject(new DOMException('The user aborted a request.', 'AbortError'));
        });
      });
    });

    const client = new ApiClient({ baseUrl: '/api/v1', fetch: mockFetch });
    const controller = new AbortController();

    setTimeout(() => controller.abort(), 20);

    await expect(client.get('/data/', { signal: controller.signal })).rejects.toMatchObject({
      code: 'ABORTED',
      status: 0,
    });
  });

  it('retries transient 429 Rate Limit with exponential backoff and succeeds', async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Throttled' } }), {
            status: 429,
            headers: { 'Content-Type': 'application/json', 'Retry-After': '1' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ success: true, count: 12 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const client = new ApiClient({
      baseUrl: '/api/v1',
      maxRetries: 2,
      retryDelayMs: 10,
      fetch: mockFetch,
    });

    const result = await client.get<{ success: boolean; count: number }>('/classes/', {
      retries: 2,
      retryDelayMs: 10,
    });

    expect(callCount).toBe(2);
    expect(result).toEqual({ success: true, count: 12 });
  });

  it('does NOT retry non-retryable 401 or 403 errors', async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(() => {
      callCount++;
      return Promise.resolve(
        new Response(JSON.stringify({ detail: 'Authentication credentials were not provided.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const client = new ApiClient({
      baseUrl: '/api/v1',
      maxRetries: 3,
      fetch: mockFetch,
    });

    await expect(client.get('/protected-resource/')).rejects.toThrow(ApiError);
    expect(callCount).toBe(1); // Exactly 1 attempt, no retries
  });

  it('triggers silent onTokenRefresh and retries request once when 401 occurs', async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation((_url, init) => {
      callCount++;
      if (callCount === 1) {
        return Promise.resolve(
          new Response(JSON.stringify({ code: 'TOKEN_EXPIRED', message: 'Token expired' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ data: 'refreshed-success' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            Authorization: init?.headers?.get('Authorization') || '',
          },
        }),
      );
    });

    const refreshMock = vi.fn().mockResolvedValue('new-refreshed-jwt');

    const client = new ApiClient({
      baseUrl: '/api/v1',
      fetch: mockFetch,
      onTokenRefresh: refreshMock,
    });

    const res = await client.get<{ data: string }>('/protected-resource/');

    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(callCount).toBe(2);
    expect(res).toEqual({ data: 'refreshed-success' });
  });
});
