import type { ErrorCode } from '../shared/api';

export const STATUS: Partial<Record<ErrorCode, number>> = {
  auth: 401,
  gone: 404,
  bad: 400,
  photo: 422,
  busy: 503,
};

export const fail = (code: ErrorCode) =>
  Object.assign(new Error(code), { statusCode: STATUS[code] ?? 409, code });
