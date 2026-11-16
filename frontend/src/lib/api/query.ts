'use client';

/**
 * Amar School Standardized API Query & Mutation State Management (M7.1 / OCE-78)
 * Provides consistent loading, empty, error, and retry abstractions across client components.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, isApiError } from './errors';
import { ApiState, ApiStatus, PaginatedResponse } from './types';

export function createInitialApiState<T>(
  initialData: T | null = null,
  isLoading = false,
): ApiState<T> {
  const empty = determineIsEmpty(initialData);
  return {
    data: initialData,
    status: isLoading ? 'loading' : initialData !== null ? (empty ? 'empty' : 'success') : 'idle',
    isLoading,
    isSuccess: initialData !== null && !empty,
    isEmpty: empty,
    isError: false,
    error: null,
  };
}

/**
 * Determine if a returned dataset represents an "empty" state
 */
export function determineIsEmpty(data: unknown): boolean {
  if (data === null || data === undefined) return true;
  if (Array.isArray(data)) return data.length === 0;

  // Handle PaginatedResponse envelope
  if (typeof data === 'object' && 'results' in (data as Record<string, unknown>)) {
    const paginated = data as PaginatedResponse<unknown>;
    return paginated.count === 0 || paginated.results.length === 0;
  }

  // Handle plain empty object
  if (typeof data === 'object' && Object.keys(data as Record<string, unknown>).length === 0) {
    return true;
  }

  return false;
}

export interface UseApiQueryOptions<T> {
  enabled?: boolean;
  initialData?: T | null;
  onSuccess?: (data: T) => void;
  onError?: (error: ApiError) => void;
}

export interface UseApiQueryResult<T> extends ApiState<T> {
  refetch: () => Promise<T | null>;
  retry: () => Promise<T | null>;
  reset: () => void;
  setData: (data: T | null) => void;
}

/**
 * Declarative hook for standard query execution with lifecycle, loading, and retry
 */
export function useApiQuery<T>(
  queryFn: (signal: AbortSignal) => Promise<T>,
  options: UseApiQueryOptions<T> = {},
): UseApiQueryResult<T> {
  const { enabled = true, initialData = null, onSuccess, onError } = options;

  const [state, setState] = useState<ApiState<T>>(() =>
    createInitialApiState(initialData, enabled && initialData === null),
  );

  const activeAbortRef = useRef<AbortController | null>(null);
  const queryFnRef = useRef(queryFn);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    queryFnRef.current = queryFn;
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  });

  useEffect(() => {
    if (!enabled) return;

    let isSubscribed = true;
    const controller = new AbortController();
    activeAbortRef.current = controller;

    // Asynchronous execution avoiding synchronous setState inside effect body
    queryFnRef
      .current(controller.signal)
      .then((result) => {
        if (!isSubscribed) return;

        const empty = determineIsEmpty(result);
        const nextStatus: ApiStatus = empty ? 'empty' : 'success';

        setState({
          data: result,
          status: nextStatus,
          isLoading: false,
          isSuccess: !empty,
          isEmpty: empty,
          isError: false,
          error: null,
        });

        if (onSuccessRef.current) {
          onSuccessRef.current(result);
        }
      })
      .catch((err: unknown) => {
        if (!isSubscribed) return;

        if (err instanceof Error && err.name === 'AbortError') return;
        if (isApiError(err) && err.code === 'ABORTED') return;

        const apiErr = isApiError(err)
          ? err
          : new ApiError({
              status: 0,
              code: 'UNKNOWN_ERROR',
              message: err instanceof Error ? err.message : String(err),
            });

        setState((prev) => ({
          ...prev,
          status: 'error',
          isLoading: false,
          isSuccess: false,
          isEmpty: false,
          isError: true,
          error: apiErr,
        }));

        if (onErrorRef.current) {
          onErrorRef.current(apiErr);
        }
      });

    return () => {
      isSubscribed = false;
      controller.abort();
    };
  }, [enabled]);

  const execute = useCallback(async (): Promise<T | null> => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
    }

    const controller = new AbortController();
    activeAbortRef.current = controller;

    setState((prev) => ({
      ...prev,
      status: 'loading',
      isLoading: true,
      isSuccess: false,
      isEmpty: false,
      isError: false,
      error: null,
    }));

    try {
      const result = await queryFnRef.current(controller.signal);
      const empty = determineIsEmpty(result);
      const nextStatus: ApiStatus = empty ? 'empty' : 'success';

      setState({
        data: result,
        status: nextStatus,
        isLoading: false,
        isSuccess: !empty,
        isEmpty: empty,
        isError: false,
        error: null,
      });

      if (onSuccessRef.current) {
        onSuccessRef.current(result);
      }

      return result;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return null;
      if (isApiError(err) && err.code === 'ABORTED') return null;

      const apiErr = isApiError(err)
        ? err
        : new ApiError({
            status: 0,
            code: 'UNKNOWN_ERROR',
            message: err instanceof Error ? err.message : String(err),
          });

      setState((prev) => ({
        ...prev,
        status: 'error',
        isLoading: false,
        isSuccess: false,
        isEmpty: false,
        isError: true,
        error: apiErr,
      }));

      if (onErrorRef.current) {
        onErrorRef.current(apiErr);
      }

      return null;
    }
  }, []);

  const reset = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
    }
    setState(createInitialApiState(initialData, false));
  }, [initialData]);

  const retry = execute;

  const setData = useCallback((newData: T | null) => {
    const empty = determineIsEmpty(newData);
    setState({
      data: newData,
      status: newData !== null ? (empty ? 'empty' : 'success') : 'idle',
      isLoading: false,
      isSuccess: newData !== null && !empty,
      isEmpty: empty,
      isError: false,
      error: null,
    });
  }, []);

  return {
    ...state,
    refetch: execute,
    retry,
    reset,
    setData,
  };
}

export interface UseApiMutationOptions<TData, TVariables> {
  onSuccess?: (data: TData, variables: TVariables) => void;
  onError?: (error: ApiError, variables: TVariables) => void;
}

export interface UseApiMutationResult<TData, TVariables> {
  data: TData | null;
  status: ApiStatus;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: ApiError | null;
  mutate: (variables: TVariables) => Promise<TData>;
  reset: () => void;
}

/**
 * Declarative hook for mutation operations (POST/PUT/PATCH/DELETE)
 */
export function useApiMutation<TData, TVariables = void>(
  mutationFn: (variables: TVariables, signal: AbortSignal) => Promise<TData>,
  options: UseApiMutationOptions<TData, TVariables> = {},
): UseApiMutationResult<TData, TVariables> {
  const { onSuccess, onError } = options;

  const [state, setState] = useState<{
    data: TData | null;
    status: ApiStatus;
    isLoading: boolean;
    isSuccess: boolean;
    isError: boolean;
    error: ApiError | null;
  }>({
    data: null,
    status: 'idle',
    isLoading: false,
    isSuccess: false,
    isError: false,
    error: null,
  });

  const activeAbortRef = useRef<AbortController | null>(null);

  const mutate = useCallback(
    async (variables: TVariables): Promise<TData> => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }

      const controller = new AbortController();
      activeAbortRef.current = controller;

      setState({
        data: null,
        status: 'loading',
        isLoading: true,
        isSuccess: false,
        isError: false,
        error: null,
      });

      try {
        const result = await mutationFn(variables, controller.signal);

        setState({
          data: result,
          status: 'success',
          isLoading: false,
          isSuccess: true,
          isError: false,
          error: null,
        });

        if (onSuccess) {
          onSuccess(result, variables);
        }

        return result;
      } catch (err: unknown) {
        const apiErr = isApiError(err)
          ? err
          : new ApiError({
              status: 0,
              code: 'UNKNOWN_ERROR',
              message: err instanceof Error ? err.message : String(err),
            });

        setState({
          data: null,
          status: 'error',
          isLoading: false,
          isSuccess: false,
          isError: true,
          error: apiErr,
        });

        if (onError) {
          onError(apiErr, variables);
        }

        throw apiErr;
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
      }
    },
    [mutationFn, onSuccess, onError],
  );

  const reset = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
    }
    setState({
      data: null,
      status: 'idle',
      isLoading: false,
      isSuccess: false,
      isError: false,
      error: null,
    });
  }, []);

  return {
    ...state,
    mutate,
    reset,
  };
}
