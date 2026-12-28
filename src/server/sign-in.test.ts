// Each way to sign in, in a fresh server with its own settings and database.

import { existsSync, mkdtempSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { SINGLE_OWNER } from '../shared/api';

/** A small sign-in provider that says whatever the test wants. */
let provider: Server;
let issuer: string;
let claims: Record<string, unknown>;
let nonce: string | null;
beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
  const key = { ...(await exportJWK(publicKey)), kid: 'k', alg: 'RS256', use: 'sig' };
  const token = () =>
    new SignJWT({ ...claims, ...(nonce && { nonce }) })
      .setProtectedHeader({ alg: 'RS256', kid: 'k' })
      .setIssuer(issuer)
      .setAudience('bon')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  provider = createServer(async (req, res) => {
    const answers = new Map<string, () => unknown>(
      Object.entries({
        '/.well-known/openid-configuration': () => ({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/me`,
          jwks_uri: `${issuer}/keys`,
          id_token_signing_alg_values_supported: ['RS256'],
        }),
        '/keys': () => ({ keys: [key] }),
        '/token': async () => ({
          access_token: 'a',
          token_type: 'Bearer',
          id_token: await token(),
        }),
        '/me': () => claims,
      }),
    );
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(await answers.get(req.url ?? '')?.()));
  });
  await new Promise<void>((ready) => provider.listen(0, '127.0.0.1', ready));
  issuer = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
});
afterAll(() => provider.close());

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
    const body = { email: SINGLE_OWNER, password };
    const headers = { 'x-forwarded-for': from };
    const res = await send('POST', '/api/auth/sign-in/email', body, headers);
    const cookie = res.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    return { status: res.statusCode, cookie };
  };
  /** All the way: to the provider, back with a code, and signed in or refused. */
  const viaProvider = async (who: Record<string, unknown>) => {
    claims = who;
    const headers = { 'x-forwarded-for': `203.0.113.${++visitors}` };
    const ask = { provider: 'oidc', callbackURL: `${ORIGIN}/`, errorCallbackURL: ORIGIN };
    const out = await send('POST', '/api/auth/sign-in/social', ask, headers);
    const { searchParams } = new URL(out.json().url);
    nonce = searchParams.get('nonce');
    const cookies = (res: typeof out) => res.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const state = encodeURIComponent(searchParams.get('state') ?? '');
    const back = await send('GET', `/api/auth/callback/oidc?code=x&state=${state}`, undefined, {
      ...headers,
      cookie: cookies(out),
    });
    return { to: String(back.headers.location), cookie: cookies(back) };
  };
  return { send, me, signIn, viaProvider };
}
const password = { AUTH: 'password', OWNER_NAME: 'Jordan', OWNER_PASSWORD: 'correct horse' };
const oidc = () => ({
  AUTH: 'oidc',
  OWNER_EMAILS: 'jordan@example.com',
  OIDC_ISSUER: issuer,
  OIDC_CLIENT_ID: 'bon',
  OIDC_CLIENT_SECRET: 'secret',
});
const jordan = { sub: '1', email: 'jordan@example.com', email_verified: true, name: 'Jordan D' };
const bill = {
  title: 'Dinner',
  totalCents: 100,
  payUrl: 'https://bunq.me/x',
  publish: true,
  lines: [{ id: 'a', name: 'Dinner', qty: 1, cents: 100, table: true }],
  people: ['Jordan', 'Anna'].map((name, i) => ({ id: name, name, color: i, owner: !i })),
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

it('stops guessing from many made-up addresses too', async () => {
  const bon = await start(password);
  const results = [];
  for (let i = 0; i < 31; i++) results.push((await bon.signIn(`guess number ${i}`)).status);
  expect(results.filter((s) => s === 401)).toHaveLength(30);
  expect(results.at(-1)).toBe(429);
}, 20_000);

it('signs in with a provider, and refuses strangers and unverified addresses', async () => {
  const bon = await start(oidc());
  const ok = await bon.viaProvider(jordan);
  expect(ok.to).toBe(`${ORIGIN}/`);
  expect((await bon.me(ok.cookie)).json()).toMatchObject({ name: 'Jordan' });
  for (const who of [
    { ...jordan, sub: '2', email: 'stranger@example.com' },
    { ...jordan, sub: '3', email: 'eva@example.com', email_verified: false },
  ]) {
    const refused = await bon.viaProvider(who);
    expect(refused.to).toContain('error=');
    expect((await bon.me(refused.cookie)).statusCode).toBe(401);
  }
});

it('keeps bills with their owner when signing in changes, and ends old sessions', async () => {
  const before = await start(password);
  const { cookie } = await before.signIn('correct horse');
  expect((await before.send('POST', '/api/bons', bill, { cookie })).statusCode).toBe(200);

  const after = await start({ ...oidc(), OWNER_EMAILS: 'jordan@example.com, eva@example.com' });
  expect((await after.me(cookie)).statusCode).toBe(401);
  const titles = async (bon: typeof after, c: string) =>
    (await bon.send('GET', '/api/bons', undefined, { cookie: c }))
      .json()
      .map((b: { title: string }) => b.title);
  expect(await titles(after, (await after.viaProvider(jordan)).cookie)).toEqual(['Dinner']);
  const eva = await after.viaProvider({
    ...jordan,
    sub: '5',
    email: 'eva@example.com',
    name: 'Eva',
  });
  expect(await titles(after, eva.cookie)).toEqual([]);
  // Another provider knows the same person by another number.
  const moved = await after.viaProvider({ ...jordan, sub: 'other-9' });
  expect(await titles(after, moved.cookie)).toEqual(['Dinner']);

  const back = await start(password);
  expect(await titles(back, (await back.signIn('correct horse')).cookie)).toEqual(['Dinner']);
});

it('tells nobody who the owner is', async () => {
  const bon = await start({ ...password, OWNER_EMAILS: 'jordan@example.com' });
  expect((await bon.send('GET', '/api/sign-in')).json()).toEqual({ method: 'password' });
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
    ['POST', '/api/bons/x/assign'],
    ['PUT', '/api/bons/x/title'],
    ['POST', '/api/bons/x/give'],
    ['POST', '/api/bons/x/treat'],
    ['POST', '/api/bons/x/groups/y/state'],
  ] as const;
  for (const settings of [password, oidc()]) {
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
  expect(await problem({ ...password, PUBLIC_URL: 'https://a.example/bon' })).toContain('path');
  expect(await problem({ ...oidc(), OIDC_ISSUER: '' })).toContain('OIDC_ISSUER');
  expect(await problem({ ...oidc(), OWNER_EMAILS: '' })).toContain('OWNER_EMAILS');
  expect(await problem({ ...password, DEFAULT_LANGUAGE: 'de' })).toContain('en, nl');
  expect(await problem({ ...password, CURRENCY: 'JPY' })).toContain('two decimals');
  expect(await problem({ ...password, CURRENCY: 'euro' })).toContain('two decimals');
  expect(existsSync(join(dir, 'bon.db'))).toBe(false);
});
