import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { fromNodeHeaders } from 'better-auth/node';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  assignInput,
  bonInput,
  claimInput,
  giveInput,
  joinInput,
  type Me,
  payInput,
  payUrlInput,
  pushInput,
  pushOffInput,
  type SignInInfo,
  stateInput,
  titleInput,
  topUpInput,
  treatInput,
  waysInput,
} from '../shared/api';
import { parseBest } from '../shared/parse-receipt';
import { auth, currentOwner, sessionId } from './auth';
import * as bons from './bons';
import { config } from './config';
import { sqlite } from './db';
import { fail } from './errors';
import { launchScreen, screenSize } from './launch-screen';
import { manifest } from './manifest';
import { pushKey, sendPaymentNotice, subscribe, unsubscribe } from './notices';
import { readPhoto } from './ocr';

const { origin, signIn } = config;

export const app = Fastify({
  logger: {
    level: config.logLevel,
    // Guest links are secrets: keep them, and cookies, out of the logs.
    serializers: {
      req: (req) => ({ method: req.method, route: req.routeOptions?.url ?? 'page', ip: req.ip }),
    },
  },
  bodyLimit: 131_072,
  trustProxy: config.trustProxy,
});

await app.register(helmet, {
  referrerPolicy: { policy: 'no-referrer' },
  strictTransportSecurity: false, // up to the proxy: it would count for every service on this host
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: origin.startsWith('https:') ? [] : null,
    },
  },
});
/** Asks the router, not the address: "/%61pi/" reaches the same routes as "/api/". */
const isApi = (req: FastifyRequest, under = '/api/') => !!req.routeOptions.url?.startsWith(under);

// A whole family can share one address, and every open page asks again every 3 seconds.
await app.register(rateLimit, {
  max: 900,
  timeWindow: 60_000,
  allowList: (req) => !isApi(req),
});

app.setErrorHandler((error, req, reply) => {
  if (error instanceof z.ZodError) return reply.code(400).send({ error: 'bad' });
  const e = error as { statusCode?: number; message: string; code?: string };
  const status = e.statusCode ?? 500;
  if (status >= 500 && status !== 503) req.log.error(error);
  if (status === 429) return reply.code(429).send({ error: 'rate' });
  const known = /^[a-z]+$/.test(e.code ?? '');
  return reply.code(status).send({ error: known ? e.code : status < 500 ? 'bad' : 'server' });
});

// Writes must come from the app itself (better-auth checks its own routes).
app.addHook('onRequest', async (req, reply) => {
  reply.header('X-Robots-Tag', 'noindex, nofollow');
  reply.header('Permissions-Policy', 'camera=(), geolocation=(), microphone=()');
  if (!isApi(req)) return;
  reply.header('Cache-Control', 'private, no-store');
  if (req.method !== 'GET' && !isApi(req, '/api/auth/') && req.headers.origin !== origin)
    throw Object.assign(new Error('origin'), { statusCode: 403 });
});

app.get('/health', () => {
  sqlite.prepare('SELECT 1').get();
  return { status: 'ok' };
});

app.get('/api/sign-in', (): SignInInfo => {
  if (signIn.method === 'oidc')
    return { method: 'oidc', provider: signIn.providerId, name: signIn.name };
  return { method: signIn.method };
});
/** Hands a request to better-auth. */
async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  const headers = fromNodeHeaders(req.headers);
  headers.set('x-forwarded-for', req.ip); // its own rate limit counts per address
  const body = req.method === 'GET' ? undefined : JSON.stringify(req.body ?? {});
  const url = new URL(req.url, origin);
  return reply.send(await auth.handler(new Request(url, { method: req.method, headers, body })));
}
app.route({ method: ['GET', 'POST'], url: '/api/auth/*', handler: authenticate });
// Passwords are counted for everyone together, because an address can be made up on a home network.
app.post('/api/auth/sign-in/email', {
  config: { rateLimit: { max: 30, timeWindow: '10 minutes', keyGenerator: () => 'everyone' } },
  handler: authenticate,
});

type Params = { Params: { id: string; token: string; group: string } };
declare module 'fastify' {
  interface FastifyRequest {
    owner: bons.Owner;
  }
}
const owner = (req: FastifyRequest) => currentOwner(fromNodeHeaders(req.headers));

// Owner routes: everything in this scope needs a signed-in owner, and :id must be their own bon.
await app.register(async (scope) => {
  scope.decorateRequest('owner', null as unknown as bons.Owner);
  scope.addHook('onRequest', async (req) => {
    const who = await owner(req);
    if (!who) throw fail('auth');
    req.owner = who;
    const { id } = req.params as { id?: string };
    if (id !== undefined && !bons.isMine(id, who.email)) throw fail('gone');
  });
  scope.addContentTypeParser(
    'image/jpeg',
    { parseAs: 'buffer', bodyLimit: 8_388_608 },
    (_req, body, done) => done(null, body),
  );

  const me = (o: bons.Owner): Me => {
    const ways = bons.getPaymentMethods(o.email);
    return {
      draftScope: createHmac('sha256', config.secret)
        .update(`draft:${o.email}`)
        .digest('base64url'),
      name: o.name,
      ways,
      currencies: bons.currenciesOf(o.email, ways),
      photos: config.photos,
      pushKey,
      canSignOut: signIn.method !== 'none',
    };
  };
  scope.get('/api/me', async (req) => me(req.owner));
  scope.put('/api/me', async (req) => {
    bons.savePaymentMethods(req.owner.email, waysInput.parse(req.body).ways);
    return me(req.owner);
  });
  scope.put('/api/notifications', async (req) => {
    if (!config.notifications) throw fail('gone');
    const session = await sessionId(fromNodeHeaders(req.headers));
    subscribe(req.owner.email, session, pushInput.parse(req.body));
    return { ok: true };
  });
  scope.delete('/api/notifications', async (req) => {
    unsubscribe(req.owner.email, pushOffInput.parse(req.body).endpoint);
    return { ok: true };
  });
  scope.get<{ Params: { bon: string } }>('/api/mine/:bon', async (req) => ({
    mine: bons.isMine(req.params.bon, req.owner.email),
  }));
  scope.get('/api/names', async (req) => bons.knownNames(req.owner.email));
  scope.get('/api/bons', async (req) => bons.list(req.owner.email));
  scope.post('/api/bons', (req) =>
    Promise.resolve(bons.save(null, bonInput.parse(req.body), req.owner)),
  );
  scope.post('/api/ocr', { bodyLimit: 8_388_608 }, async (req) => {
    if (!config.photos || !Buffer.isBuffer(req.body)) throw fail('photo');
    return parseBest(await readPhoto(req.body));
  });
  scope.get<Params>('/api/bons/:id', async (req) => bons.byId(req.params.id));
  scope.put<Params>('/api/bons/:id', async (req) =>
    bons.save(req.params.id, bonInput.parse(req.body), req.owner),
  );
  scope.delete<Params>('/api/bons/:id', async (req) => {
    bons.remove(req.params.id);
    return { ok: true };
  });
  scope.put<Params>('/api/bons/:id/pay-url', async (req) =>
    bons.setPayUrl(req.params.id, z.object({ payUrl: payUrlInput }).parse(req.body).payUrl),
  );
  // The owner's part is done without anyone checking it, so only they can add someone to it.
  scope.post<Params>('/api/bons/:id/join', async (req) =>
    bons.join(bons.byId(req.params.id), joinInput.parse(req.body).personIds, true),
  );
  scope.post<Params>('/api/bons/:id/claim', async (req) =>
    bons.ownerClaim(req.params.id, claimInput.parse(req.body)),
  );
  scope.put<Params>('/api/bons/:id/title', async (req) =>
    bons.rename(req.params.id, titleInput.parse(req.body).title),
  );
  scope.post<Params>('/api/bons/:id/assign', async (req) =>
    bons.assign(req.params.id, assignInput.parse(req.body)),
  );
  scope.post<Params>('/api/bons/:id/give', async (req) =>
    bons.give(req.params.id, giveInput.parse(req.body)),
  );
  scope.post<Params>('/api/bons/:id/treat', async (req) =>
    bons.setTreat(req.params.id, treatInput.parse(req.body)),
  );
  scope.post<Params>('/api/bons/:id/groups/:group/state', async (req) =>
    bons.setState(req.params.id, req.params.group, stateInput.parse(req.body)),
  );
});

// Guest routes: whoever has the link.
app.get<Params & { Querystring: { group?: string } }>('/api/b/:token', async (req) =>
  bons.guestView(bons.byToken(req.params.token), req.query.group),
);
app.post<Params>('/api/b/:token/join', async (req) =>
  bons.join(bons.byToken(req.params.token), joinInput.parse(req.body).personIds),
);
app.post<Params>('/api/b/:token/:group/claim', async (req) =>
  bons.guestClaim(req.params.token, req.params.group, claimInput.parse(req.body)),
);
app.post<Params>('/api/b/:token/:group/pay', async (req) =>
  bons.pay(req.params.token, req.params.group, payInput.parse(req.body).cents),
);
const paymentReport = z.object({ revision: z.string().regex(/^\d+$/).transform(Number) });
app.post<Params>('/api/b/:token/:group/went-to-pay', async (req) => {
  bons.wentToPay(req.params.token, req.params.group, paymentReport.parse(req.query).revision);
  return { ok: true };
});
/** The guest never waits for, or hears about, the owner's notification. */
export const notify = (notice: bons.PaymentNotice) =>
  void sendPaymentNotice(notice).catch((error: Error) => app.log.warn(error.message));
app.post<Params>('/api/b/:token/:group/said-paid', async (req) => {
  const { view, notice } = bons.sayPaid(
    req.params.token,
    req.params.group,
    paymentReport.parse(req.query).revision,
  );
  if (notice) notify(notice);
  return view;
});
app.post<Params>('/api/b/:token/:group/top-up', async (req) =>
  bons.topUp(req.params.token, req.params.group, topUpInput.parse(req.body).picks),
);
app.post<Params>('/api/b/:token/:group/reopen', async (req) =>
  bons.guestReopen(req.params.token, req.params.group),
);

const web = resolve(process.env.WEB_DIR ?? './dist/web');
if (existsSync(web)) {
  // Everyone starts in this language and can switch; the preview of a shared link follows it too.
  const texts = { en: 'Tap what you had.', nl: 'Tik aan wat je had.' };
  const page = readFileSync(resolve(web, 'index.html'), 'utf8')
    .replace(
      '<html lang="en">',
      `<html lang="${config.language}" data-currency="${config.currency}" data-numbers="${config.numbers}">`,
    )
    .replace(texts.en, texts[config.language]);
  // Installing starts at the owner's page. A guest who keeps a link should get that link.
  const guestPage = page.replace(/<link rel="manifest"[^>]*>/, '');
  const sendPage = (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .type('text/html; charset=utf-8')
      .header('Cache-Control', 'no-cache')
      .send(req.url.startsWith('/b/') ? guestPage : page);
  app.get('/', sendPage);
  app.get('/index.html', sendPage);
  app.get('/manifest.webmanifest', (_req, reply) =>
    reply.type('application/manifest+json').header('Cache-Control', 'no-cache').send(manifest),
  );
  app.get('/launch/:width/:height', {
    config: { rateLimit: { max: 10, timeWindow: 60_000, allowList: [] } },
    handler: async (req, reply) =>
      reply
        .type('image/png')
        .header('Cache-Control', 'public, max-age=86400')
        .send(await launchScreen(resolve(web, 'mark.svg'), screenSize.parse(req.params))),
  });
  await app.register(fastifyStatic, {
    root: web,
    wildcard: false,
    index: false,
    globIgnore: ['index.html'],
    // The names in here change with the contents.
    setHeaders: (reply, path) => {
      if (path.startsWith(resolve(web, 'assets')))
        reply.header('Cache-Control', 'public, max-age=31536000, immutable');
    },
  });
  app.setNotFoundHandler((req, reply) =>
    req.url.startsWith('/api/') ? reply.code(404).send({ error: 'gone' }) : sendPage(req, reply),
  );
}
