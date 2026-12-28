import type { ErrorCode } from '../shared/api';

export class ApiError extends Error {
  constructor(public code: ErrorCode | 'offline') {
    super(code);
  }
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const blob = body instanceof Blob;
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': blob ? body.type : 'application/json' },
    body: body === undefined ? undefined : blob ? body : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError('offline');
  });
  const data = await res.json().catch(() => ({ error: 'server' }));
  if (!res.ok) throw new ApiError(data.error ?? 'server');
  return data as T;
}
