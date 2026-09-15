'use client';

import { API_BASE_PATH } from '@/shared/constants';
import type { ApiErrorResponse } from '@/shared/api';

/**
 * Browser API client. Cookies carry auth; a 401 triggers one silent refresh + retry so a
 * lapsed 15-minute access token is invisible to the user.
 */
export class ApiClientError extends Error {
  constructor(readonly response: ApiErrorResponse) {
    super(response.message);
    this.name = 'ApiClientError';
  }
  get code() {
    return this.response.code;
  }
  get status() {
    return this.response.statusCode;
  }
  get details() {
    return this.response.details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Raw FormData for uploads. */
  form?: FormData;
  signal?: AbortSignal;
}

let refreshing: Promise<boolean> | null = null;

async function refreshOnce(): Promise<boolean> {
  refreshing ??= fetch(`${API_BASE_PATH}/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
    credentials: 'include',
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${API_BASE_PATH}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    credentials: 'include',
    signal: options.signal,
  });

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const error = (data ?? {
      statusCode: res.status,
      code: 'INTERNAL_ERROR',
      message: 'Request failed.',
      requestId: '',
      timestamp: '',
      path,
    }) as ApiErrorResponse;
    const expired =
      res.status === 401 && (error.code === 'AUTH_TOKEN_EXPIRED' || error.code === 'AUTH_REQUIRED');
    if (expired && retry && !path.startsWith('/auth/refresh') && (await refreshOnce())) {
      return api<T>(path, options, false);
    }
    throw new ApiClientError(error);
  }
  return data as T;
}
