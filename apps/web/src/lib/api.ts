import type { ApiEnvelope } from '@medrishi/types';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Array<{ field?: string; message: string }>,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    token?: string | null;
    branchId?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.branchId) {
    headers['X-Branch-Id'] = options.branchId;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || json.error) {
    throw new ApiClientError(
      res.status,
      json.error?.code ?? 'API_ERROR',
      json.error?.message ?? `Request failed (${res.status})`,
      json.error?.details,
    );
  }
  return json.data as T;
}

export async function apiPagedRequest<T>(
  path: string,
  options: {
    token?: string | null;
    branchId?: string | null;
  } = {},
): Promise<{ items: T; pagination: { total: number; page: number; limit: number } }> {
  const headers: Record<string, string> = {};
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.branchId) headers['X-Branch-Id'] = options.branchId;

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || json.error) {
    throw new ApiClientError(
      res.status,
      json.error?.code ?? 'API_ERROR',
      json.error?.message ?? `Request failed (${res.status})`,
      json.error?.details,
    );
  }
  return {
    items: json.data as T,
    pagination: json.meta.pagination ?? { total: 0, page: 1, limit: 25 },
  };
}
