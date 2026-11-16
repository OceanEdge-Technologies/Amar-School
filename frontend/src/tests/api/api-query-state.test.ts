import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/errors';
import {
  createInitialApiState,
  determineIsEmpty,
  useApiMutation,
  useApiQuery,
} from '../../lib/api/query';

describe('API Query & Mutation State Management (M7.1 / OCE-78)', () => {
  describe('determineIsEmpty', () => {
    it('accurately identifies empty datasets', () => {
      expect(determineIsEmpty(null)).toBe(true);
      expect(determineIsEmpty(undefined)).toBe(true);
      expect(determineIsEmpty([])).toBe(true);
      expect(determineIsEmpty({})).toBe(true);
      expect(determineIsEmpty({ count: 0, next: null, previous: null, results: [] })).toBe(true);
      expect(determineIsEmpty({ count: 10, next: null, previous: null, results: [] })).toBe(true);
    });

    it('accurately identifies populated datasets', () => {
      expect(determineIsEmpty(['student-1'])).toBe(false);
      expect(determineIsEmpty({ id: 'ay-2026', name: '2026-2027' })).toBe(false);
      expect(determineIsEmpty({ count: 1, next: null, previous: null, results: [{ id: 1 }] })).toBe(
        false,
      );
      expect(determineIsEmpty(42)).toBe(false);
      expect(determineIsEmpty('data')).toBe(false);
    });
  });

  describe('createInitialApiState', () => {
    it('creates idle initial state when no initialData is passed', () => {
      const state = createInitialApiState();
      expect(state.status).toBe('idle');
      expect(state.data).toBeNull();
      expect(state.isLoading).toBe(false);
      expect(state.isSuccess).toBe(false);
      expect(state.isEmpty).toBe(true);
      expect(state.isError).toBe(false);
      expect(state.error).toBeNull();
    });

    it('creates success initial state when populated initialData is provided', () => {
      const state = createInitialApiState([{ id: 1 }]);
      expect(state.status).toBe('success');
      expect(state.data).toHaveLength(1);
      expect(state.isSuccess).toBe(true);
      expect(state.isEmpty).toBe(false);
    });
  });

  describe('useApiQuery', () => {
    it('executes query and transitions to success state', async () => {
      const sampleData = [{ id: 'ay-1', name: '2026' }];
      const queryFn = vi.fn().mockResolvedValue(sampleData);

      const { result } = renderHook(() => useApiQuery(() => queryFn()));

      expect(result.current.isLoading).toBe(true);
      expect(result.current.status).toBe('loading');

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.isLoading).toBe(false);
      expect(result.current.isSuccess).toBe(true);
      expect(result.current.status).toBe('success');
      expect(result.current.data).toEqual(sampleData);
      expect(result.current.isEmpty).toBe(false);
    });

    it('transitions to empty state when query returns empty array', async () => {
      const queryFn = vi.fn().mockResolvedValue([]);

      const { result } = renderHook(() => useApiQuery(() => queryFn()));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.isLoading).toBe(false);
      expect(result.current.status).toBe('empty');
      expect(result.current.isEmpty).toBe(true);
      expect(result.current.isSuccess).toBe(false);
      expect(result.current.data).toEqual([]);
    });

    it('captures ApiError and transitions to error state on rejection', async () => {
      const apiError = new ApiError({
        status: 403,
        code: 'PERMISSION_DENIED',
        message: 'Forbidden',
      });
      const queryFn = vi.fn().mockRejectedValue(apiError);

      const { result } = renderHook(() => useApiQuery(() => queryFn()));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.isLoading).toBe(false);
      expect(result.current.isError).toBe(true);
      expect(result.current.status).toBe('error');
      expect(result.current.error).toBe(apiError);
    });

    it('allows manual retry and refetch', async () => {
      let callCount = 0;
      const queryFn = vi.fn().mockImplementation(() => {
        callCount++;
        return Promise.resolve({ count: callCount });
      });

      const { result } = renderHook(() => useApiQuery(() => queryFn()));

      await act(async () => {
        await Promise.resolve();
      });
      expect(result.current.data).toEqual({ count: 1 });

      await act(async () => {
        await result.current.retry();
      });
      expect(result.current.data).toEqual({ count: 2 });
    });
  });

  describe('useApiMutation', () => {
    it('executes mutation and manages lifecycle states', async () => {
      const mutationFn = vi.fn().mockResolvedValue({ id: 101, created: true });
      const onSuccess = vi.fn();

      const { result } = renderHook(() => useApiMutation(mutationFn, { onSuccess }));

      expect(result.current.status).toBe('idle');
      expect(result.current.isLoading).toBe(false);

      let mutatePromise: Promise<any>;
      act(() => {
        mutatePromise = result.current.mutate({ name: 'Class 9' });
      });

      expect(result.current.isLoading).toBe(true);
      expect(result.current.status).toBe('loading');

      await act(async () => {
        await mutatePromise;
      });

      expect(result.current.isLoading).toBe(false);
      expect(result.current.isSuccess).toBe(true);
      expect(result.current.status).toBe('success');
      expect(result.current.data).toEqual({ id: 101, created: true });
      expect(onSuccess).toHaveBeenCalledWith({ id: 101, created: true }, { name: 'Class 9' });
    });

    it('handles mutation errors and preserves ApiError fields', async () => {
      const apiError = new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: { name: ['This field is required.'] },
      });
      const mutationFn = vi.fn().mockRejectedValue(apiError);
      const onError = vi.fn();

      const { result } = renderHook(() => useApiMutation(mutationFn, { onError }));

      let rejectedErr: any;
      await act(async () => {
        try {
          await result.current.mutate({});
        } catch (e) {
          rejectedErr = e;
        }
      });

      expect(rejectedErr).toBe(apiError);
      expect(result.current.isError).toBe(true);
      expect(result.current.status).toBe('error');
      expect(result.current.error?.details.name).toContain('This field is required.');
      expect(onError).toHaveBeenCalledWith(apiError, {});
    });
  });
});
