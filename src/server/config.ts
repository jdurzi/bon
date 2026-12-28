// Every setting, read once. docs/configuration.md describes them.

import { randomBytes } from 'node:crypto';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { SINGLE_OWNER } from '../shared/single-owner';

const production = process.env.NODE_ENV === 'production';

/** A setting, or the contents of the file in NAME_FILE, for Docker secrets. */
function read(name: string): string | undefined {
  const file = process.env[`${name}_FILE`];
  const value = file ? readFileSync(file, 'utf8') : process.env[name];
  return value?.trim() || undefined;
}
function required(name: string, why: string): string {
  const value = read(name);
  if (!value) throw new Error(`${name} is not set: ${why}`);
  return value;
}
function choice<T extends string>(name: string, options: readonly T[], standard: T): T {
  const value = (read(name) ?? standard) as T;
  if (!options.includes(value)) throw new Error(`${name} must be one of: ${options.join(', ')}`);
  return value;
}
const list = (value = '') =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const database = resolve(read('DATABASE_PATH') ?? './data/bon.db');
checkFolder(dirname(database));

/** A mounted folder, or a backup put back in it, often belongs to another user. */
function checkFolder(folder: string) {
  const { R_OK, W_OK, X_OK } = constants;
  const check = (path: string, mode: number) => {
    try {
      accessSync(path, mode);
    } catch (cause) {
      const [user, group] = [process.getuid?.(), process.getgid?.()];
      const need = mode & W_OK ? 'writable' : 'readable';
      const fix = `Run "chown -R ${user}:${group}" on the data folder, and do not mount it read-only`;
      throw new Error(`${path} is not ${need} by user ${user}. ${fix}`, { cause });
    }
  };
  if (!existsSync(folder)) mkdirSync(folder, { recursive: true });
  check(folder, R_OK | W_OK | X_OK);
  if (existsSync(database)) check(database, R_OK | W_OK);
  for (const key of ['secret', 'bank.key'].map((name) => join(folder, name)))
    if (existsSync(key)) check(key, R_OK);
}

/** Signs the sessions. Made on the first start and kept next to the database, unless it is set. */
function secret(): string {
  const set = read('AUTH_SECRET');
  if (set && set.length < 32) throw new Error('AUTH_SECRET must be at least 32 characters');
  if (set) return set;
  const file = join(dirname(database), 'secret');
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  return readFileSync(file, 'utf8');
}

/** One owner, without a provider. Bills move along when that changes later; see owners.ts. */
const single = () => ({
  email: SINGLE_OWNER,
  name: production
    ? required('OWNER_NAME', 'guests see who they pay')
    : (read('OWNER_NAME') ?? 'Alex'),
});

function signIn() {
  const guess = read('OIDC_CLIENT_ID')
    ? 'oidc'
    : production || read('OWNER_PASSWORD')
      ? 'password'
      : 'none';
  const method = choice('AUTH', ['password', 'oidc', 'none'], guess);
  if (method === 'none') return { method, owner: single() };
  if (method === 'password') {
    const why = 'choose one, or set the OIDC settings, or AUTH=none';
    const password = required('OWNER_PASSWORD', why);
    if (password.length < 8) throw new Error('OWNER_PASSWORD must be at least 8 characters');
    return { method, owner: single(), password };
  }
  return {
    method,
    emails: list(
      required('OWNER_EMAILS', 'who may sign in, or * for everyone your provider lets in'),
    ).map((e) => e.toLowerCase()),
    issuer: required('OIDC_ISSUER', 'the address of your provider').replace(/\/$/, ''),
    clientId: required('OIDC_CLIENT_ID', 'from your provider'),
    clientSecret: required('OIDC_CLIENT_SECRET', 'from your provider'),
    /** For a provider that does not send a name. */
    fallbackName: read('OWNER_NAME') ?? 'Bon',
    /** On the sign-in button. */
    name: read('OIDC_NAME'),
    /** Part of the callback address and stored with each account, so it cannot change later. */
    providerId: read('OIDC_PROVIDER_ID') ?? 'oidc',
  };
}

function currency(code: string): string {
  const style = { style: 'currency', currency: code } as const;
  const known = Intl.supportedValuesOf('currency').includes(code);
  const decimals =
    known && new Intl.NumberFormat('en', style).resolvedOptions().maximumFractionDigits;
  // All amounts are in hundredths, so yen and dinars do not fit.
  if (decimals !== 2)
    throw new Error('CURRENCY must be a code with two decimals, such as EUR, USD or GBP');
  return code;
}
/** What bills can be in. The first is for new ones. */
const currencies = () => [
  ...new Set(list(read('CURRENCY') ?? 'EUR').map((code) => currency(code.toUpperCase()))),
];

/** Empty: every visitor sees numbers the way their own device writes them. */
function numbers(): string {
  const locale = read('NUMBER_FORMAT') ?? 'auto';
  if (locale === 'auto') return '';
  try {
    const [known] = Intl.NumberFormat.supportedLocalesOf(locale);
    if (known) return known;
  } catch {
    // Not even the shape of a locale: the same message helps.
  }
  throw new Error('NUMBER_FORMAT must be auto or a region such as nl-NL, en-GB or de-CH');
}

const url = production
  ? required('PUBLIC_URL', 'the address people open')
  : (read('PUBLIC_URL') ?? 'http://localhost:5173');

if (new URL(url).pathname !== '/')
  throw new Error('PUBLIC_URL cannot have a path: give Bon its own (sub)domain');

const trustProxy = read('TRUST_PROXY') ?? 'loopback, uniquelocal';

export const config = {
  origin: new URL(url).origin,
  port: Number(read('PORT') ?? 3000),
  host: read('HOST') ?? (production ? '0.0.0.0' : '127.0.0.1'),
  trustProxy: trustProxy === 'none' ? false : list(trustProxy),
  logLevel: read('LOG_LEVEL') ?? 'info',
  database,
  secret: secret(),
  bankKey:
    process.env.BANK_KEY_FILE || process.env.BANK_KEY !== undefined
      ? required('BANK_KEY', 'a 32-byte encryption key in hex')
      : undefined,
  signIn: signIn(),
  language: choice('DEFAULT_LANGUAGE', ['en', 'nl'], 'en'),
  currencies: currencies(),
  numbers: numbers(),
  photos: choice('PHOTOS', ['on', 'off'], 'on') === 'on',
};
