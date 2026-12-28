// Each way to sign in, in a fresh server with its own settings and database.

import { createCipheriv } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OAuth2Server } from 'oauth2-mock-server';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { SINGLE_OWNER } from '../shared/single-owner';

/** A real OpenID Connect provider on this machine, that says whatever the test wants. */
const provider = new OAuth2Server();
let claims: Record<string, unknown>;
beforeAll(async () => {
  await provider.issuer.keys.generate('RS256');
  await provider.start(0, '127.0.0.1');
  provider.service.on('beforeTokenSigning', (token) => {
    Object.assign(token.payload, claims, { aud: 'bon' });
  });
});
afterAll(() => provider.stop());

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
    const cookies = (res: typeof out) => res.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    // The provider agrees at once and sends the browser back to Bon.
    const agreed = await fetch(out.json().url, { redirect: 'manual' });
    const callback = new URL(agreed.headers.get('location') ?? '');
    const back = await send('GET', callback.pathname + callback.search, undefined, {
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
  OIDC_ISSUER: provider.issuer.url ?? '',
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

const problem = (settings: Record<string, string>) =>
  start(settings).then(
    () => 'started',
    (e: Error) => e.message,
  );

// Root may write everywhere, so there is nothing to see.
it.skipIf(process.getuid?.() === 0)('explains a data folder it cannot write to', async () => {
  chmodSync(dir, 0o500);
  expect(await problem(password)).toContain(`${dir} is not writable by user`);
  chmodSync(dir, 0o700);
  const key = join(dir, 'bank.key');
  writeFileSync(key, 'a'.repeat(64), { mode: 0o200 });
  expect(await problem(password)).toContain(`${key} is not readable by user`);
  chmodSync(key, 0o400); // reading is enough for a key
  expect(await problem(password)).toBe('started');
});

it('explains a missing or wrong setting', async () => {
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
  expect(await problem({ ...password, NUMBER_FORMAT: 'comma, please' })).toContain('nl-NL');
  expect(existsSync(join(dir, 'bon.db'))).toBe(false);
});

const single = { AUTH: 'none', OWNER_NAME: 'Jordan' };
const payUrl = 'https://bunq.me/test';
const link = { kind: 'link', value: payUrl, name: '' };
const iban = { kind: 'iban', value: 'NL91ABNA0417164300', name: 'J. Example' };
const payid = { kind: 'payid', value: '+61412345678', name: 'Jo Example' };
const bank = { ways: [link, iban, payid] };
/** What an owner had until 1.4. */
const older = { ways: [link, iban] };

it('keeps encrypted settings across single-owner restarts and sign-in changes', async () => {
  const first = await start(single);
  expect((await first.send('PUT', '/api/me', bank)).statusCode).toBe(200);
  expect((await first.send('POST', '/api/bons', { ...bill, payUrl: '' })).statusCode).toBe(200);
  const { sqlite } = await import('./db');
  const raw = () => sqlite.prepare('SELECT * FROM owner_setting').get() as { bank_details: string };
  const saved = raw();
  expect(saved).toMatchObject({
    iban: '',
    account_name: '',
    bank_details: expect.stringMatching(/^v1:/),
  });
  for (const secret of [link.value, iban.value, iban.name, payid.value, payid.name])
    expect(JSON.stringify(saved)).not.toContain(secret);
  expect(statSync(join(dir, 'bank.key')).mode & 0o777).toBe(0o600);
  const again = await start(single);
  expect((await again.me('')).json()).toMatchObject(bank);
  await again.send('PUT', '/api/me', bank);
  expect(raw().bank_details).not.toBe(saved.bank_details);
  const moved = await start(oidc());
  expect((await moved.me((await moved.viaProvider(jordan)).cookie)).json()).toMatchObject(bank);
  const back = await start(password);
  expect((await back.me((await back.signIn(password.OWNER_PASSWORD)).cookie)).json()).toMatchObject(
    bank,
  );
});

it('upgrades plaintext in place, and rejects wrong keys or modified records without losing data', async () => {
  const settings = { ...single, BANK_KEY: 'ab'.repeat(32) };
  await start(settings);
  const { sqlite } = await import('./db');
  sqlite
    .prepare('INSERT INTO owner_setting(email,pay_url,iban,account_name) VALUES(?,?,?,?)')
    .run(SINGLE_OWNER, payUrl, iban.value, iban.name);
  const upgraded = await start(settings);
  expect((await upgraded.me('')).json()).toMatchObject(older);
  expect(existsSync(join(dir, 'bank.key'))).toBe(false);
  const saved = sqlite.prepare('SELECT * FROM owner_setting').get() as { bank_details: string };
  expect(saved).toMatchObject({
    iban: '',
    account_name: '',
    bank_details: expect.stringMatching(/^v1:/),
  });
  for (const suffix of ['', '-wal']) {
    const file = join(dir, `bon.db${suffix}`);
    if (!existsSync(file)) continue;
    const bytes = readFileSync(file);
    expect(bytes.includes(iban.value)).toBe(false);
    expect(bytes.includes(iban.name)).toBe(false);
  }
  await expect(start({ ...settings, BANK_KEY: 'cd'.repeat(32) })).rejects.toThrow(
    'Cannot authenticate',
  );
  await expect(start(single)).rejects.toThrow('Missing bank.key');
  expect((await (await start(settings)).me('')).json()).toMatchObject(older);
  sqlite
    .prepare('UPDATE owner_setting SET bank_details=?')
    .run(`${saved.bank_details.slice(0, -8)}AAAAAAAA`);
  await expect(start(settings)).rejects.toThrow('Cannot authenticate');
});

it('accepts a separate secret file and binds the encrypted record to its owner', async () => {
  const file = join(dir, 'external.key');
  writeFileSync(file, `${'cd'.repeat(32)}\n`);
  const settings = { ...single, BANK_KEY_FILE: file };
  const first = await start(settings);
  await first.send('PUT', '/api/me', bank);
  expect((await (await start(settings)).me('')).json()).toMatchObject(bank);
  expect(existsSync(join(dir, 'bank.key'))).toBe(false);
  const { sqlite } = await import('./db');
  sqlite.prepare('UPDATE owner_setting SET email=?').run('another@example.com');
  await expect(start(settings)).rejects.toThrow('Cannot authenticate');
});

it('moves the link and the encrypted IBAN of 1.4 into one list', async () => {
  const settings = { ...single, BANK_KEY: 'ab'.repeat(32) };
  await start(settings);
  const { sqlite } = await import('./db');
  const nonce = Buffer.alloc(12, 1);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(settings.BANK_KEY, 'hex'), nonce);
  cipher.setAAD(Buffer.from(`bon:bank:v1:${SINGLE_OWNER}`));
  const body = cipher.update(JSON.stringify({ iban: iban.value, accountName: iban.name }));
  const record = Buffer.concat([nonce, body, cipher.final(), cipher.getAuthTag()]);
  sqlite
    .prepare('INSERT INTO owner_setting(email,pay_url,bank_details) VALUES(?,?,?)')
    .run(SINGLE_OWNER, payUrl, `v1:${record.toString('base64')}`);
  const before = await start(settings);
  expect((await before.me('')).json()).toMatchObject(older);
  expect(sqlite.prepare('SELECT pay_url FROM owner_setting').get()).toEqual({ pay_url: '' });
});

it('keeps older bills in the currency they were made in', async () => {
  const first = await start(single);
  await first.send('POST', '/api/bons', bill);
  const { sqlite } = await import('./db');
  sqlite.prepare("UPDATE receipt SET currency=''").run();
  const currencies = async (bon: typeof first) =>
    (await bon.send('GET', '/api/bons')).json().map((b: { currency: string }) => b.currency);
  expect(await currencies(await start({ ...single, CURRENCY: 'usd' }))).toEqual(['USD']);
  expect(await currencies(await start({ ...single, CURRENCY: 'AUD' }))).toEqual(['USD']);
});

it('sends notifications only to where the owner is signed in', async () => {
  const bon = await start(password);
  const { sqlite } = await import('./db');
  const phones = () => sqlite.prepare('SELECT count(*) AS n FROM push_subscription').get();
  const { cookie } = await bon.signIn('correct horse');
  const phone = {
    endpoint: 'https://web.push.apple.com/phone',
    keys: { p256dh: 'BKey', auth: 'auth' },
    language: 'en',
  };
  expect((await bon.send('PUT', '/api/notifications', phone)).statusCode).toBe(401);
  expect((await bon.send('PUT', '/api/notifications', phone, { cookie })).statusCode).toBe(200);
  expect(phones()).toEqual({ n: 1 });
  await bon.send('POST', '/api/auth/sign-out', {}, { cookie });
  expect(phones()).toEqual({ n: 0 });
});

it('has nothing to do with notifications when they are off', async () => {
  const bon = await start({ ...single, NOTIFICATIONS: 'off' });
  expect((await bon.me('')).json()).toMatchObject({ pushKey: null });
  expect((await bon.send('PUT', '/api/notifications', {})).statusCode).toBe(404);
  const { pushKey } = (await (await start(single)).me('')).json();
  expect(pushKey).toMatch(/^B[\w-]{86}$/);
});
