// Each way to sign in, in a fresh server with its own settings and database.
import { existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const ORIGIN = 'http://localhost:5173';
let dir: string;
let visitors = 0;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bon-'));
});
afterEach(() => vi.unstubAllEnvs());

async function start(settings: Record<string, string>) {
  vi.unstubAllEnvs();
  vi.resetModules();
  const all = { PUBLIC_URL: ORIGIN, LOG_LEVEL: 'silent', NODE_ENV: 'production' };
  const env = { ...all, DATABASE_PATH: join(dir, 'bon.db'), ...settings };
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const { app } = await import('./app');
  const send = (
    method: 'GET' | 'PUT' | 'POST' | 'DELETE',
    url: string,
    payload?: object,
    headers: Record<string, string> = {},
  ) => app.inject({ method, url, payload, headers: { origin: ORIGIN, ...headers } });
  const me = async (cookie: string) => send('GET', '/api/me', undefined, { cookie });
  /** Every try comes from another address, unless told otherwise: too many from one are refused. */
  const signIn = async (password: string, from = `203.0.113.${++visitors}`) => {
    const { email } = (await send('GET', '/api/sign-in')).json();
    const body = { email, password };
    const headers = { 'x-forwarded-for': from };
    const res = await send('POST', '/api/auth/sign-in/email', body, headers);
    const cookie = res.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    return { status: res.statusCode, cookie };
  };
  return { send, me, signIn };
}
const password = { AUTH: 'password', OWNER_NAME: 'Jordan', OWNER_PASSWORD: 'correct horse' };
const oidc = {
  AUTH: 'oidc',
  OWNER_EMAILS: 'jordan@example.com',
  OIDC_ISSUER: 'http://127.0.0.1:9',
  OIDC_CLIENT_ID: 'bon',
  OIDC_CLIENT_SECRET: 'secret',
};

it('signs in with a password, and signs everyone out when it changes', async () => {
  const bon = await start(password);
  expect((await bon.signIn('wrong horse')).status).toBe(401);
  const { status, cookie } = await bon.signIn('correct horse');
  expect(status).toBe(200);
  expect((await bon.me(cookie)).json()).toMatchObject({
    name: 'Jordan',
  });

  // A restart keeps the session, thanks to the secret next to the database.
  expect(statSync(join(dir, 'secret')).mode & 0o777).toBe(0o600);
  const again = await start(password);
  expect((await again.me(cookie)).statusCode).toBe(200);

  const changed = await start({ ...password, OWNER_PASSWORD: 'battery staple' });
  expect((await changed.me(cookie)).statusCode).toBe(401);
  expect((await changed.signIn('correct horse')).status).toBe(401);
  expect((await changed.signIn('battery staple')).status).toBe(200);
});

it('stops someone who keeps guessing', async () => {
  const bon = await start(password);
  const tries = [1, 2, 3, 4, 5].map((n) => bon.signIn(`guess number ${n}`, '198.51.100.7'));
  expect((await Promise.all(tries)).at(-1)?.status).toBe(429);
  expect((await bon.signIn('correct horse')).status).toBe(200);
});

it('does not let anyone make an account', async () => {
  const bon = await start(password);
  const res = await bon.send('POST', '/api/auth/sign-up/email', {
    email: 'owner@bon.local',
    name: 'Someone',
    password: 'long enough',
  });
  expect(res.statusCode).toBeGreaterThanOrEqual(400);
});

it('opens without signing in only when AUTH is none', async () => {
  const bon = await start({ AUTH: 'none', OWNER_NAME: 'Jordan' });
  expect((await bon.send('GET', '/api/me')).json()).toMatchObject({
    name: 'Jordan',
    canSignOut: false,
  });
});

it('keeps every owner route closed without a session', async () => {
  const routes = [
    ['GET', '/api/me'],
    ['PUT', '/api/me'],
    ['GET', '/api/names'],
    ['GET', '/api/mine/x'],
    ['GET', '/api/bons'],
    ['POST', '/api/bons'],
    ['POST', '/api/ocr'],
    ['GET', '/api/bons/x'],
    ['PUT', '/api/bons/x'],
    ['DELETE', '/api/bons/x'],
    ['PUT', '/api/bons/x/pay-url'],
    ['POST', '/api/bons/x/claim'],
    ['POST', '/api/bons/x/give'],
    ['POST', '/api/bons/x/treat'],
    ['POST', '/api/bons/x/groups/y/state'],
  ] as const;
  for (const settings of [password, oidc]) {
    const bon = await start(settings);
    for (const [method, url] of routes)
      expect([url, (await bon.send(method, url)).statusCode]).toEqual([url, 401]);
  }
});

it('explains a missing or wrong setting', async () => {
  const problem = (settings: Record<string, string>) =>
    start(settings).then(
      () => 'started',
      (e: Error) => e.message,
    );
  expect(await problem({})).toContain('OWNER_PASSWORD');
  expect(await problem({ OWNER_PASSWORD: 'correct horse' })).toContain('OWNER_NAME');
  expect(await problem({ ...password, OWNER_PASSWORD: 'short' })).toContain('8 characters');
  expect(await problem({ ...password, AUTH: 'yes' })).toContain('password, oidc, none');
  expect(await problem({ ...password, PUBLIC_URL: '' })).toContain('PUBLIC_URL');
  expect(await problem({ ...oidc, OIDC_ISSUER: '' })).toContain('OIDC_ISSUER');
  expect(await problem({ ...oidc, OWNER_EMAILS: '' })).toContain('OWNER_EMAILS');
  expect(await problem({ ...password, DEFAULT_LANGUAGE: 'de' })).toContain('en, nl');
  expect(await problem({ ...password, CURRENCY: 'JPY' })).toContain('two decimals');
  expect(await problem({ ...password, CURRENCY: 'euro' })).toContain('two decimals');
  expect(existsSync(join(dir, 'bon.db'))).toBe(false);
});
