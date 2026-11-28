import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODES,
  ApiError,
  isApiError,
  isAuthError,
  isConflictError,
  isNetworkError,
  isNotFoundError,
  isPermissionDeniedError,
  isRateLimitError,
  isServerError,
  isValidationError,
  getApiErrorMessage,
} from '../../lib/api/errors';

describe('ApiError & Structured Error Handling (M7.1 / OCE-78)', () => {
  it('parses standard DRF field validation errors into details mapping', () => {
    const payload = {
      phone_number: ['মোবাইল নম্বরটি ১১ সংখ্যার হতে হবে।', 'এই নম্বরে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে।'],
      name: ['নামের দৈর্ঘ্য কমপক্ষে ৩ অক্ষর হতে হবে।'],
    };

    const response = new Response(JSON.stringify(payload), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'x-request-id': 'req-test-99' },
    });

    const err = ApiError.fromResponse(response, payload);

    expect(err.status).toBe(400);
    expect(err.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
    expect(err.traceId).toBe('req-test-99');
    expect(err.details.phone_number).toHaveLength(2);
    expect(err.details.phone_number[0]).toContain('১১ সংখ্যার');
    expect(err.details.name).toHaveLength(1);
    expect(err.getUserMessage('bn')).toBe('প্রদত্ত তথ্যে কিছু ত্রুটি রয়েছে। দয়া করে সংশোধন করুন।');
    expect(err.getUserMessage('en')).toBe(
      'There are errors in the submitted data. Please correct them.',
    );
    expect(isValidationError(err)).toBe(true);
    expect(isApiError(err)).toBe(true);
  });

  it('parses 401 unauthorized and token expiration errors', () => {
    const payload = {
      error: {
        code: 'TOKEN_EXPIRED',
        message: 'Access token has expired.',
      },
    };

    const response = new Response(JSON.stringify(payload), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });

    const err = ApiError.fromResponse(response, payload);

    expect(err.status).toBe(401);
    expect(err.code).toBe('TOKEN_EXPIRED');
    expect(isAuthError(err)).toBe(true);
    expect(err.getUserMessage('bn')).toBe('আপনার সেশনের মেয়াদ শেষ হয়েছে। দয়া করে পুনরায় লগইন করুন।');
    expect(err.getUserMessage('en')).toBe('Your access token has expired. Please log in again.');
  });

  it('parses 403 permission denied and pending membership errors', () => {
    const payload = {
      error: {
        code: 'ACCOUNT_PENDING',
        message: 'Your membership is pending approval by the Head Teacher.',
      },
    };

    const response = new Response(JSON.stringify(payload), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });

    const err = ApiError.fromResponse(response, payload);

    expect(err.status).toBe(403);
    expect(err.code).toBe('ACCOUNT_PENDING');
    expect(isPermissionDeniedError(err)).toBe(true);
    expect(err.getUserMessage('bn')).toContain('অনুমোদনের অপেক্ষায়');
    expect(err.getUserMessage('en')).toContain('pending institution approval');
  });

  it('parses 404 not found errors', () => {
    const response = new Response(JSON.stringify({ detail: 'Not found.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });

    const err = ApiError.fromResponse(response, { detail: 'Not found.' });

    expect(err.status).toBe(404);
    expect(err.code).toBe(API_ERROR_CODES.NOT_FOUND);
    expect(isNotFoundError(err)).toBe(true);
    expect(err.getUserMessage('bn')).toBe('অনুরোধকৃত তথ্যটি সার্ভারে খুঁজে পাওয়া যায়নি।');
  });

  it('parses 409 conflict errors', () => {
    const payload = {
      error: {
        code: 'CONFLICT',
        message: 'Active academic year already exists for this institution.',
      },
    };

    const response = new Response(JSON.stringify(payload), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });

    const err = ApiError.fromResponse(response, payload);

    expect(err.status).toBe(409);
    expect(err.code).toBe(API_ERROR_CODES.CONFLICT);
    expect(isConflictError(err)).toBe(true);
    expect(err.getUserMessage('bn')).toContain('তথ্যের বিরোধ');
  });

  it('parses 429 rate limit with Retry-After header and account lockout', () => {
    const payload = {
      error: {
        code: 'ACCOUNT_LOCKED',
        message: 'Consecutive failed login attempts. Try again in 900 seconds.',
      },
    };

    const response = new Response(JSON.stringify(payload), {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '900',
      },
    });

    const err = ApiError.fromResponse(response, payload);

    expect(err.status).toBe(429);
    expect(err.code).toBe('ACCOUNT_LOCKED');
    expect(err.retryAfterSeconds).toBe(900);
    expect(isRateLimitError(err)).toBe(true);
    expect(err.getUserMessage('bn')).toContain('অ্যাকাউন্ট সাময়িকভাবে লক');
  });

  it('parses 500 server errors and non-JSON HTML error pages', () => {
    const htmlResponse = new Response('<html><body>502 Bad Gateway</body></html>', {
      status: 502,
      headers: { 'Content-Type': 'text/html' },
    });

    const err = ApiError.fromResponse(htmlResponse, '<html><body>502 Bad Gateway</body></html>');

    expect(err.status).toBe(502);
    expect(err.code).toBe(API_ERROR_CODES.SERVER_ERROR);
    expect(isServerError(err)).toBe(true);
    expect(err.getUserMessage('bn')).toBe(
      'সার্ভারে একটি সাময়িক সমস্যা হয়েছে। দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
    );
  });

  it('constructs network connectivity failure via fromNetworkError', () => {
    const networkErr = new TypeError('Failed to fetch');
    const err = ApiError.fromNetworkError(networkErr);

    expect(err.status).toBe(0);
    expect(err.code).toBe(API_ERROR_CODES.NETWORK_ERROR);
    expect(isNetworkError(err)).toBe(true);
    expect(err.getUserMessage('bn')).toBe(
      'ইন্টারনেট সংযোগ বিচ্ছিন্ন অথবা সার্ভারে যোগাযোগ করা সম্ভব হচ্ছে না।',
    );
    expect(err.getUserMessage('en')).toBe('Network connection error. Unable to reach the server.');
  });

  it('constructs timeout error with formatted duration via timeout factory', () => {
    const err = ApiError.timeout(10000);

    expect(err.status).toBe(0);
    expect(err.code).toBe(API_ERROR_CODES.TIMEOUT);
    expect(err.message).toContain('10s');
    expect(err.getUserMessage('bn')).toContain('১০ সেকেন্ড');
    expect(err.getUserMessage('en')).toContain('10 seconds');
  });
});

describe('getApiErrorMessage', () => {
  it('prefers concrete DRF field messages over the generic status text', () => {
    const payload = {
      subject_id: 'This subject is already linked to the selected class.',
    };
    const response = new Response(JSON.stringify(payload), { status: 409 });
    const err = ApiError.fromResponse(response, payload);

    expect(err.message).toBe('Request failed with status 409');
    expect(getApiErrorMessage(err, 'en')).toBe(
      'This subject is already linked to the selected class.',
    );
  });

  it('joins multiple field messages and falls back for plain errors', () => {
    const payload = {
      slot: ['Teacher Amina already teaches Class 10 on Sunday 08:30-09:15.'],
      class_id: ['Class is not active.'],
    };
    const err = ApiError.fromResponse(new Response('{}', { status: 400 }), payload);

    expect(getApiErrorMessage(err, 'bn')).toContain('Teacher Amina');
    expect(getApiErrorMessage(err, 'bn')).toContain('Class is not active.');
    expect(getApiErrorMessage(new Error('boom'), 'bn', 'fallback')).toBe('boom');
    expect(getApiErrorMessage({}, 'bn', 'fallback')).toBe('fallback');
  });
});
