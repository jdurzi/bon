import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { genericOAuth } from 'better-auth/plugins';
import type { Owner } from './bons';
import { config } from './config';
import { db } from './db';
import { settleOwners } from './owners';
import * as schema from './schema';

const { signIn, origin } = config;

const isOwner = (email: string) =>
  signIn.method === 'oidc'
    ? signIn.emails.includes('*') || signIn.emails.includes(email.toLowerCase())
    : email === signIn.owner.email;

export const auth = betterAuth({
  appName: 'Bon',
  baseURL: origin,
  secret: config.secret,
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  trustedOrigins: [origin],
  emailAndPassword: { enabled: signIn.method === 'password', disableSignUp: true },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  // The verified email address decides who someone is, also after a change of provider.
  account: { accountLinking: { enabled: true } },
  rateLimit: { enabled: true, window: 60, max: 30 },
  plugins:
    signIn.method === 'oidc'
      ? [
          genericOAuth({
            config: [
              {
                providerId: signIn.providerId,
                clientId: signIn.clientId,
                clientSecret: signIn.clientSecret,
                discoveryUrl: `${signIn.issuer}/.well-known/openid-configuration`,
                scopes: ['openid', 'profile', 'email'],
                pkce: true,
                requireIdTokenVerification: true,
              },
            ],
          }),
        ]
      : [],
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (!isOwner(user.email) || !user.emailVerified)
            throw new Error('Only an owner with a verified email address can sign in');
          return { data: user };
        },
      },
    },
  },
  advanced: { useSecureCookies: origin.startsWith('https://') },
});

/** Makes the account for OWNER_PASSWORD, or follows a changed one and signs everyone out. */
async function syncPassword(owner: Owner, password: string) {
  const { internalAdapter, password: hashing } = await auth.$context;
  const found = await internalAdapter.findUserByEmail(owner.email, { includeAccounts: true });
  const user =
    found?.user ??
    (await internalAdapter.createUser(
      { ...owner, emailVerified: true },
      { method: 'email-password' },
    ));
  if (user.name !== owner.name) await internalAdapter.updateUser(user.id, { name: owner.name });
  const current = found?.accounts.find((a) => a.providerId === 'credential')?.password;
  if (current && (await hashing.verify({ hash: current, password }))) return;
  const hash = await hashing.hash(password);
  if (current) await internalAdapter.updatePassword(user.id, hash);
  else
    await internalAdapter.linkAccount({
      userId: user.id,
      providerId: 'credential',
      accountId: user.id,
      password: hash,
    });
  await internalAdapter.deleteUserSessions(user.id);
}
settleOwners();
if (signIn.method === 'password') await syncPassword(signIn.owner, signIn.password);

/** Where they are signed in; nothing without a sign-in. */
export const sessionId = async (headers: Headers) =>
  signIn.method === 'none' ? null : ((await auth.api.getSession({ headers }))?.session.id ?? null);

/** The owner who is asking, if any. */
export async function currentOwner(headers: Headers): Promise<Owner | null> {
  if (signIn.method === 'none') return signIn.owner;
  const user = (await auth.api.getSession({ headers }))?.user;
  if (!user || !isOwner(user.email)) return null;
  if (signIn.method === 'password') return signIn.owner;
  const name = user.name.trim().split(' ')[0] || signIn.fallbackName;
  return { email: user.email.toLowerCase(), name };
}
