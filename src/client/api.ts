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

/** Shrinks a photo in the browser; redrawing it also drops the location stored in the file. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => {
    throw new ApiError('photo');
  });
  const k = Math.min(1, 3400 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) =>
    c.toBlob((b) => (b ? ok(b) : no(new ApiError('photo'))), 'image/jpeg', 0.88),
  );
}
