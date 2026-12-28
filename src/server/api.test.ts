// Exercises the API through Fastify's inject against a throwaway database.

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BonView } from '../shared/api';
import { finished, members, owed, unclaimedCents } from '../shared/split';
import { randomFrom } from '../shared/test-random';

// Who is asking comes from a header here; signing in has tests of its own.
const owners = ['jordan@example.com', 'eva@example.com'];
vi.mock('./auth', async (original) => ({
  ...(await original<typeof import('./auth')>()),
  currentOwner: async (headers: Headers) => {
    const email = headers.get('x-test-owner') ?? '';
    const name = email.charAt(0).toUpperCase() + email.slice(1).split('@')[0];
    return owners.includes(email) ? { email, name } : null;
  },
}));

// Notifications stop here instead of at a phone.
const { sent, refuse } = vi.hoisted(() => ({
  sent: [] as { endpoint: string; notification: Record<string, string> }[],
  refuse: { status: 0 },
}));
vi.mock('web-push', () => {
  class WebPushError extends Error {
    statusCode = refuse.status;
  }
  return {
    WebPushError,
    sendNotification: async ({ endpoint }: { endpoint: string }, message: string) => {
      if (refuse.status) throw new WebPushError('refused');
      sent.push({ endpoint, ...JSON.parse(message) });
    },
  };
});

const ORIGIN = 'http://localhost:5173';
let app: Awaited<typeof import('./app')>['app'];

beforeAll(async () => {
  Object.assign(process.env, {
    DATABASE_PATH: join(mkdtempSync(join(tmpdir(), 'bon-')), 'test.db'),
    OWNER_EMAILS: 'jordan@example.com,eva@example.com',
    PUBLIC_URL: ORIGIN,
    LOG_LEVEL: 'silent',
  });
  ({ app } = await import('./app'));
  await app.ready();
});

// Spread over addresses, so the tests stay under the rate limit.
let calls = 0;
async function call<T = BonView>(
  method: string,
  url: string,
  payload?: unknown,
  as = 'jordan@example.com',
) {
  const res = await app.inject({
    remoteAddress: `10.0.0.${calls++ % 250}`,
    method: method as 'GET',
    url,
    payload: payload as object,
    headers: { origin: ORIGIN, 'x-test-owner': as },
  });
  return { status: res.statusCode, body: res.json() as T & { error?: string } };
}
const input = (over: object = {}) => ({
  title: 'Kerst',
  totalCents: 10000,
  payUrl: 'https://tikkie.me/pay/x',
  publish: true,
  lines: [
    { id: 'a', name: 'Wijn', qty: 1, cents: 3600, table: false },
    { id: 'b', name: 'Bier', qty: 3, cents: 1400, table: false },
    { id: 'c', name: 'Fooi', qty: 1, cents: 5000, table: true },
  ],
  people: ['Jordan', 'Anna', 'Bram', 'Cees'].map((name, i) => ({
    id: `x${i}`,
    name,
    color: i,
    owner: i === 0,
  })),
  ...over,
});

let bon: BonView, url: string;
const [WINE, BEER] = [0, 1];
beforeEach(async () => {
  bon = (await call('POST', '/api/bons', input())).body;
  url = `/api/b/${bon.token}`;
});
const enter = async (...who: number[]) => {
  const path = who.length > 1 && who.includes(0) ? `/api/bons/${bon.id}/join` : `${url}/join`;
  const personIds = who.map((i) => bon.people[i]!.id);
  return (await call<{ groupId: string }>('POST', path, { personIds })).body.groupId;
};
const tap = (group: string, l: number, who: number[], slot = 0, on = true) =>
  call('POST', `${url}/${group}/claim`, {
    lineId: bon.lines[l]!.id,
    slot,
    on,
    personIds: who.map((i) => bon.people[i]!.id),
  });

const bonNow = async () => (await call('GET', `/api/bons/${bon.id}`)).body;
/** Pays what the guest's page would show, unless told otherwise. */
const pay = async (group: string, cents?: number) => {
  const b = await bonNow();
  const shown = owed(
    b,
    members(b, group).map((p) => p.id),
  );
  return call('POST', `${url}/${group}/pay`, { cents: cents ?? shown });
};
/** Fixed amounts, open picks and what nobody has yet always make up the bill. */
const expectComplete = (b: BonView) => {
  const fixed = b.groups.filter((g) => g.state !== 'picking');
  const open = b.people.filter((p) => !fixed.some((g) => g.id === p.groupId));
  const sum =
    fixed.reduce((n, g) => n + g.amountCents!, 0) +
    owed(
      b,
      open.map((p) => p.id),
    );
  expect(sum + unclaimedCents(b)).toBe(b.totalCents);
};

describe('API', () => {
  it('refuses to share a bon that does not add up, or without an https link', async () => {
    expect((await call('POST', '/api/bons', input({ totalCents: 9999 }))).body.error).toBe('sum');
    expect((await call('POST', '/api/bons', input({ payUrl: 'javascript:alert(1)' }))).status).toBe(
      400,
    );
    expect(
      (await call('POST', '/api/bons', input({ totalCents: 9999, payUrl: '', publish: false })))
        .status,
    ).toBe(200);
  });

  it('runs a whole evening with a couple, to the last cent', async () => {
    const jordan = await enter(0),
      couple = await enter(1, 2),
      cees = await enter(3);
    for (const [g, who] of [
      [jordan, [0]],
      [couple, [1, 2]],
      [cees, [3]],
    ] as const) {
      await tap(g, WINE, [...who]);
      await tap(g, BEER, [...who], who[0] === 0 ? 0 : who[0] === 1 ? 1 : 2);
    }
    const j = await pay(jordan);
    expect(j.body.groups.find((g) => g.id === jordan)!.state).toBe('paid');
    const c = await pay(couple);
    expect(c.body.ways[0]?.value).toBe('https://tikkie.me/pay/x');
    await pay(cees);
    let b = (await call('POST', `/api/bons/${bon.id}/groups/${couple}/state`, { state: 'paid' }))
      .body;
    expect(finished(b)).toBe(false);
    b = (await call('POST', `/api/bons/${bon.id}/groups/${cees}/state`, { state: 'paid' })).body;
    expect(finished(b)).toBe(true);
    expect(b.groups.reduce((n, g) => n + g.amountCents!, 0)).toBe(10000);
    expect(b.groups.find((g) => g.id === couple)!.amountCents).toBe(1800 + 467 + 2500);
  });

  it('keeps a fixed slot closed to others until it is reopened', async () => {
    const anna = await enter(1),
      bram = await enter(2);
    await tap(anna, WINE, [1]);
    await pay(anna);
    expect((await tap(bram, WINE, [2])).body.error).toBe('locked');
    expect((await tap(anna, WINE, [1], 0, false)).body.error).toBe('locked');
    expect((await call('PUT', `/api/bons/${bon.id}`, input())).body.error).toBe('locked');
    await call('POST', `${url}/${anna}/reopen`);
    expect((await tap(bram, WINE, [2])).status).toBe(200);
  });

  it('decides one winner when joining and fixing happen at once', async () => {
    const anna = await enter(1),
      bram = await enter(2);
    await tap(anna, WINE, [1]);
    const results = await Promise.all([pay(anna, 3600 + 1250), tap(bram, WINE, [2])]);
    // Either Anna's full price is fixed, or Bram shares it and she has to look again.
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('returns the same group on a second phone and refuses to split a fixed one', async () => {
    const couple = await enter(1, 2);
    expect(await enter(2, 1)).toBe(couple);
    await pay(couple);
    expect(await enter(1)).toBe(couple);
    expect(
      (await call('POST', `${url}/join`, { personIds: [bon.people[1]!.id, bon.people[3]!.id] }))
        .body.error,
    ).toBe('taken');
  });

  it('shows guests no payment link early, no owner token, and no way to act for others', async () => {
    const anna = await enter(1);
    const { body } = await call('GET', `${url}?group=${anna}`);
    expect(body.payUrl).toBe('');
    expect(body.token).toBeUndefined();
    expect((await tap(anna, WINE, [2])).status).toBe(400);
    expect((await call('GET', '/api/b/wrong')).status).toBe(404);
    const other = (await call('POST', '/api/bons', input())).body;
    const cross = await call('POST', `${url}/${anna}/claim`, {
      lineId: other.lines[0]!.id,
      slot: 0,
      on: true,
      personIds: [bon.people[1]!.id],
    });
    expect(cross.status).toBe(404);
  });

  it('does not let a guest undo a confirmed payment', async () => {
    const anna = await enter(1);
    await pay(anna);
    await call('POST', `/api/bons/${bon.id}/groups/${anna}/state`, { state: 'paid' });
    expect((await call('POST', `${url}/${anna}/reopen`)).body.error).toBe('locked');
  });

  it('keeps claims through an edit and drops those that no longer fit', async () => {
    const anna = await enter(1);
    await tap(anna, WINE, [1]);
    await tap(anna, BEER, [1], 2);
    const lines = bon.lines.map((l) => (l.name === 'Bier' ? { ...l, qty: 2 } : l));
    const { body } = await call('PUT', `/api/bons/${bon.id}`, input({ lines, people: bon.people }));
    expect(body.claims).toEqual([
      {
        lineId: bon.lines[0]!.id,
        slot: 0,
        personId: bon.people[1]!.id,
        treat: false,
        extra: false,
      },
    ]);
    expect(body.people[1]!.groupId).toBe(anna);
  });

  it('lets the owner pay for someone else, before or after amounts are fixed', async () => {
    const jordan = await enter(0),
      anna = await enter(1),
      bram = await enter(2);
    const treat = (l: number, who: number, on: boolean) =>
      call('POST', `/api/bons/${bon.id}/treat`, {
        lineId: bon.lines[l]!.id,
        personIds: [bon.people[who]!.id],
        on,
      });
    await tap(anna, WINE, [1]);
    await tap(bram, WINE, [2]);
    await pay(jordan);
    await pay(anna);
    const amounts = (b: BonView) =>
      [jordan, anna, bram].map((g) => b.groups.find((x) => x.id === g)!.amountCents);
    expect(amounts((await treat(WINE, 1, true)).body)).toEqual([1250 + 1800, 1250, null]);
    expect(amounts((await treat(WINE, 1, false)).body)).toEqual([1250, 1250 + 1800, null]);
    await treat(WINE, 1, true);
    // Bram's own half does not change by a cent, and a paid amount can no longer be shifted.
    expect((await pay(bram)).body.groups.find((g) => g.id === bram)!.amountCents).toBe(1250 + 1800);
    await call('POST', `/api/bons/${bon.id}/groups/${bram}/state`, { state: 'paid' });
    expect((await treat(WINE, 2, true)).body.error).toBe('locked');
    expect((await treat(BEER, 1, true)).body.error).toBe('gone');
    expect((await treat(WINE, 0, true)).body.error).toBe('bad');
  });

  it('keeps a treat with the person it was given to, and the totals right', async () => {
    const jordan = await enter(0),
      anna = await enter(1),
      bram = await enter(2);
    const claimBeer = (on: boolean) =>
      call('POST', `/api/bons/${bon.id}/claim`, {
        lineId: bon.lines[BEER]!.id,
        slot: 0,
        personIds: [bon.people[1]!.id],
        on,
      });
    await claimBeer(true);
    await call('POST', `/api/bons/${bon.id}/treat`, {
      lineId: bon.lines[BEER]!.id,
      personIds: [bon.people[1]!.id],
      on: true,
    });
    await pay(jordan);
    const mine = (b: BonView) => b.groups.find((g) => g.id === jordan)!.amountCents;
    expect(mine((await call('GET', `/api/bons/${bon.id}`)).body)).toBe(1250 + 467);
    expect((await tap(anna, BEER, [1], 0, false)).body.error).toBe('locked');
    // Someone who shares it takes over part of what the owner pays, also after that was fixed.
    expect(mine((await tap(bram, BEER, [2])).body)).toBe(1250 + 234);
    await tap(bram, BEER, [2], 0, false);
    expect(mine((await claimBeer(false)).body)).toBe(1250);
  });

  it('adds something after paying, and only asks for the difference', async () => {
    const couple = await enter(1, 2),
      cees = await enter(3);
    const add = (g: string, ...picks: [number, number][]) =>
      call('POST', `${url}/${g}/top-up`, {
        picks: picks.map(([l, slot]) => ({ lineId: bon.lines[l]!.id, slot })),
      });
    const set = (state: string) =>
      call('POST', `/api/bons/${bon.id}/groups/${couple}/state`, { state });
    const own = (b: BonView) => b.groups.find((g) => g.id === couple)!;
    await tap(cees, BEER, [3], 2);
    await tap(couple, BEER, [1, 2], 0);
    expect((await add(couple, [BEER, 1])).body.error).toBe('locked');
    await pay(couple);
    expect((await add(couple, [BEER, 1])).body.error).toBe('locked');
    await set('paid');
    // Taken, for everyone, or not there: nothing is changed, also not by the good pick beside it.
    expect((await add(couple, [BEER, 1], [BEER, 2])).body.error).toBe('locked');
    expect((await add(couple, [2, 0])).body.error).toBe('gone');
    expect((await add(couple, [BEER, 9])).body.error).toBe('gone');
    expect(own((await call('GET', `/api/bons/${bon.id}`)).body)).toMatchObject({
      state: 'paid',
      amountCents: 2967,
      paidCents: 0,
    });

    expect(own((await add(couple, [BEER, 1])).body)).toMatchObject({
      state: 'pending',
      amountCents: 2967 + 467,
      paidCents: 2967,
    });
    // Changing their mind takes off only the extra.
    const back = (await call('POST', `${url}/${couple}/reopen`)).body;
    expect(own(back)).toMatchObject({ state: 'paid', amountCents: 2967, paidCents: 0 });
    expect(back.claims.filter((c) => c.slot === 1)).toEqual([]);

    await add(couple, [BEER, 1]);
    expect(own((await set('paid')).body)).toMatchObject({ state: 'paid', amountCents: 3434 });
    // Undoing the tick asks for the extra again, not for everything.
    expect(own((await set('pending')).body)).toMatchObject({
      state: 'pending',
      amountCents: 3434,
      paidCents: 2967,
    });
    await set('paid');
    expect(own((await add(couple, [WINE, 0])).body)).toMatchObject({
      state: 'pending',
      amountCents: 3434 + 3600,
      paidCents: 3434,
    });
    // The owner can take it off too.
    expect(own((await set('picking')).body)).toMatchObject({
      state: 'paid',
      amountCents: 3434,
      paidCents: 0,
    });
    expect(own((await set('picking')).body)).toMatchObject({
      state: 'picking',
      amountCents: null,
      paidCents: 0,
    });
  });

  it.each([
    ['with items', () => input()],
    ['with one amount', () => plain()],
  ])(
    'never leaves the parts and the total apart, whatever people do: %s',
    async (_, make) => {
      const rnd = randomFrom(12);
      bon = (await call('POST', '/api/bons', make())).body;
      url = `/api/b/${bon.token}`;
      for (let i = 0; i < 500; i++) {
        const before = await bonNow();
        const line = before.lines[rnd(before.lines.length)]!;
        const [slot, person, other] = [
          rnd(line.qty),
          before.people[rnd(4)]!,
          before.people[rnd(4)]!,
        ];
        const group = before.groups[rnd(before.groups.length || 1)]?.id ?? 'none';
        const us = members(before, group).map((p) => p.id);
        const [guest, own] = [`${url}/${group}`, `/api/bons/${bon.id}`];
        const pick = { lineId: line.id, slot, on: rnd(4) > 0, free: rnd(2) > 0 };
        const actions = [
          () => call('POST', `${own}/join`, { personIds: [...new Set([person.id, other.id])] }),
          () => call('POST', `${guest}/claim`, { ...pick, personIds: us }),
          () => call('POST', `${guest}/claim`, { ...pick, personIds: us }),
          () => pay(group),
          () => call('POST', `${guest}/reopen`),
          () => call('POST', `${guest}/top-up`, { picks: [{ lineId: line.id, slot }] }),
          () =>
            call('POST', `${own}/groups/${group}/state`, {
              state: ['picking', 'pending', 'paid'][rnd(3)],
            }),
          () => call('POST', `${own}/treat`, { ...pick, personIds: [person.id] }),
          () =>
            call('POST', `${own}/assign`, {
              lineId: line.id,
              personIds: [...new Set([person.id, other.id])],
            }),
          () => call('POST', `${own}/give`, { lineId: line.id, personId: person.id }),
          () => call('POST', `${own}/claim`, { ...pick, personIds: [person.id] }),
        ];
        expect((await actions[rnd(actions.length)]!()).status).toBeLessThan(500);
        const b = await bonNow();
        expectComplete(b);
        for (const g of b.groups) expect(g.paidCents).toBeLessThanOrEqual(g.amountCents ?? 0);
      }
    },
    30_000,
  ); // The build server is slower than a laptop.

  it('settles someone at once when everything is a treat', async () => {
    const lines = [{ id: 'a', name: 'Kaas', qty: 1, cents: 1800, table: false }];
    bon = (await call('POST', '/api/bons', input({ lines, totalCents: 1800 }))).body;
    url = `/api/b/${bon.token}`;
    const anna = await enter(1);
    expect((await pay(anna)).body.error).toBe('nothing');
    await tap(anna, 0, [1]);
    await call('POST', `/api/bons/${bon.id}/treat`, {
      lineId: bon.lines[0]!.id,
      personIds: [bon.people[1]!.id],
      on: true,
    });
    expect((await pay(anna)).body.groups[0]).toMatchObject({
      state: 'paid',
      amountCents: 0,
    });
  });

  it('undoes a tick without losing the amount, and can reopen the choice', async () => {
    const anna = await enter(1);
    const set = (state: string) =>
      call('POST', `/api/bons/${bon.id}/groups/${anna}/state`, { state });
    expect((await set('paid')).body.error).toBe('locked');
    await pay(anna);
    await set('paid');
    expect((await set('pending')).body.groups[0]).toMatchObject({
      state: 'pending',
      amountCents: 1250,
    });
    expect((await set('picking')).body.groups[0]).toMatchObject({
      state: 'picking',
      amountCents: null,
    });
  });

  it('keeps every owner route closed to the other owner', async () => {
    const eva = 'eva@example.com';
    const anna = await enter(1);
    await tap(anna, WINE, [1]);
    await pay(anna);
    const id = `/api/bons/${bon.id}`;
    const before = JSON.stringify((await call('GET', id)).body);
    const tries: [string, string, unknown?][] = [
      ['GET', id],
      ['PUT', id, input()],
      ['DELETE', id],
      ['PUT', `${id}/pay-url`, { payUrl: 'https://bunq.me/eva' }],
      [
        'POST',
        `${id}/claim`,
        { lineId: bon.lines[BEER]!.id, slot: 0, personIds: [bon.people[2]!.id], on: true },
      ],
      [
        'POST',
        `${id}/treat`,
        { lineId: bon.lines[WINE]!.id, personIds: [bon.people[1]!.id], on: true },
      ],
      ['POST', `${id}/groups/${anna}/state`, { state: 'paid' }],
    ];
    for (const [method, path, body] of tries)
      expect([path, (await call(method, path, body, eva)).status]).toEqual([path, 404]);
    expect(JSON.stringify((await call('GET', id)).body)).toBe(before);
    expect(
      (await call<{ mine: boolean }>('GET', `/api/mine/${bon.id}`, undefined, eva)).body.mine,
    ).toBe(false);
    expect((await call('GET', '/api/bons', undefined, 'someone@example.com')).status).toBe(401);
  });

  it('gives each owner their own list and names', async () => {
    const eva = 'eva@example.com';
    const made = (
      await call(
        'POST',
        '/api/bons',
        input({
          title: 'Van Eva',
          payUrl: 'https://bunq.me/eva',
          people: [
            { id: 'a', name: 'Eva', color: 0, owner: true },
            { id: 'b', name: 'Oma', color: 1, owner: false },
          ],
        }),
        eva,
      )
    ).body;
    const titles = async (as: string) =>
      (await call<{ title: string }[]>('GET', '/api/bons', undefined, as)).body.map((b) => b.title);
    expect(await titles(eva)).toEqual(['Van Eva']);
    expect(await titles('jordan@example.com')).not.toContain('Van Eva');
    expect((await call('GET', '/api/names', undefined, eva)).body).toEqual({
      all: ['Oma'],
      last: ['Oma'],
    });
    expect((await call('GET', `/api/b/${made.token}`)).body.ownerName).toBe('Eva');
  });

  const plain = (over: object = {}) =>
    input({
      title: 'Kaartjes',
      totalCents: 18000,
      lines: [{ id: 'a', name: 'Kaartjes', qty: 1, cents: 18000, table: true }],
      ...over,
    });

  it('keeps a link for one bill apart from the ways the owner is always paid', async () => {
    const as = 'eva@example.com';
    const ways = [
      { kind: 'iban', value: 'NL91ABNA0417164300', name: 'E. Jansen' },
      { kind: 'link', value: 'https://bunq.me/eva', name: '' },
    ];
    const labels = (b: BonView) => b.ways.map((way) => way.label);
    await call('PUT', '/api/me', { ways }, as);
    const { body } = await call(
      'POST',
      '/api/bons',
      input({ payUrl: 'https://tikkie.me/pay/y' }),
      as,
    );
    expect(labels(body)).toEqual(['Tikkie', 'bunq', 'IBAN']);
    const without = await call('PUT', `/api/bons/${body.id}/pay-url`, { payUrl: '' }, as);
    expect(labels(without.body)).toEqual(['bunq', 'IBAN']);
    const me = await call<{ ways: object[] }>('GET', '/api/me', undefined, as);
    expect(me.body.ways).toEqual(ways);
    // What changes in the settings also changes on bills that are already shared.
    await call('PUT', '/api/me', { ways: [] }, as);
    expect(labels((await call('GET', `/api/bons/${body.id}`, undefined, as)).body)).toEqual([]);
  });

  it('splits a plain amount: people only pay, and the owner is done at once', async () => {
    bon = (await call('POST', '/api/bons', plain())).body;
    url = `/api/b/${bon.token}`;
    expect(bon.groups).toMatchObject([{ state: 'paid', amountCents: 4500 }]);
    // Still easy to correct while nobody else has paid.
    const fixed = (
      await call(
        'PUT',
        `/api/bons/${bon.id}`,
        plain({
          totalCents: 20000,
          lines: [{ ...bon.lines[0]!, cents: 20000 }],
          people: bon.people,
        }),
      )
    ).body;
    expect(fixed.groups).toMatchObject([{ state: 'paid', amountCents: 5000 }]);
    const groups = [await enter(1, 2), await enter(3)];
    const amounts = [];
    for (const g of groups)
      amounts.push((await pay(g)).body.groups.find((x) => x.id === g)!.amountCents);
    expect(amounts).toEqual([10000, 5000]);
    expect((await call('PUT', `/api/bons/${bon.id}`, plain())).body.error).toBe('locked');
    let b = bon;
    for (const g of groups)
      b = (await call('POST', `/api/bons/${bon.id}/groups/${g}/state`, { state: 'paid' })).body;
    expect(finished(b)).toBe(true);
  });

  it('lets someone pay together with the owner', async () => {
    bon = (await call('POST', '/api/bons', plain())).body;
    url = `/api/b/${bon.token}`;
    const both = await enter(0, 1);
    expect((await pay(both)).body.groups).toMatchObject([
      { id: both, state: 'paid', amountCents: 9000 },
    ]);
  });

  it('works when the owner paid but did not join', async () => {
    const others = input().people.filter((p) => !p.owner);
    bon = (await call('POST', '/api/bons', plain({ people: others }))).body;
    url = `/api/b/${bon.token}`;
    expect([bon.people.length, bon.groups.length, bon.ownerName]).toEqual([3, 0, 'Jordan']);
    const anna = await enter(0);
    expect((await pay(anna)).body.groups).toMatchObject([{ state: 'pending', amountCents: 6000 }]);
    expect(
      (await call('POST', '/api/bons', plain({ people: input().people.filter((p) => p.owner) })))
        .body.error,
    ).toBe('bad');
  });

  it('gives the owner something to pick again when lines are added', async () => {
    bon = (await call('POST', '/api/bons', plain())).body;
    const b = (await call('PUT', `/api/bons/${bon.id}`, input({ people: bon.people }))).body;
    expect(b.groups).toMatchObject([{ state: 'picking', amountCents: null }]);
  });

  it('gives two people who tap at the same moment a piece each', async () => {
    const [anna, bram] = [await enter(1), await enter(2)];
    const free = (g: string, who: number) =>
      call('POST', `${url}/${g}/claim`, {
        lineId: bon.lines[BEER]!.id,
        slot: 0,
        on: true,
        free: true,
        personIds: [bon.people[who]!.id],
      });
    await Promise.all([free(anna, 1), free(bram, 2), free(bram, 2)]);
    const slots = (await bonNow()).claims.map((c) => c.slot).sort();
    expect(slots).toEqual([0, 1, 2]);
    expect((await free(anna, 1)).body.error).toBe('picked');
  });

  it('fixes only the amount that was on screen', async () => {
    const [anna, bram] = [await enter(1), await enter(2)];
    await tap(anna, WINE, [1]);
    await tap(bram, WINE, [2]);
    expect((await pay(anna, 1250 + 3600)).body.error).toBe('changed');
    expect((await pay(anna)).status).toBe(200);
    const paid = (cents: number) =>
      call('POST', `/api/bons/${bon.id}/groups/${anna}/state`, { state: 'paid', cents });
    expect((await paid(1)).body.error).toBe('changed');
    expect((await paid(1250 + 1800)).status).toBe(200);
  });

  it('keeps a couple together once their amount is fixed', async () => {
    bon = (await call('POST', '/api/bons', plain())).body;
    url = `/api/b/${bon.token}`;
    const [jordan, anna, bram, cees] = [0, 1, 2, 3];
    const together = await enter(jordan, anna);
    await pay(together);
    const joining = (...who: number[]) =>
      call('POST', `/api/bons/${bon.id}/join`, { personIds: who.map((i) => bon.people[i]!.id) });
    expect((await joining(jordan, bram)).body.error).toBe('taken');
    expect((await joining(anna, cees)).body.error).toBe('taken');
    expectComplete(await bonNow());
    // The owner turns out not to have joined: whoever paid with them has to pay for themselves.
    const people = bon.people.filter((p) => !p.owner);
    const b = (await call('PUT', `/api/bons/${bon.id}`, plain({ lines: bon.lines, people }))).body;
    expect(b.groups.map((g) => g.state)).toEqual(['picking']);
    expectComplete(b);
  });

  it('lets only the owner add someone to their own part, which nobody checks', async () => {
    const who = { personIds: [bon.people[0]!.id, bon.people[1]!.id] };
    expect((await call('POST', `${url}/join`, who)).body.error).toBe('owner');
    const own = `/api/bons/${bon.id}/join`;
    expect((await call('POST', own, who, 'stranger@example.com')).body.error).toBe('auth');
    expect((await call('POST', own, who, 'eva@example.com')).body.error).toBe('gone');
    expect((await call('POST', own, who)).status).toBe(200);
  });

  it('finishes when someone had nothing', async () => {
    const lines = [{ id: 'a', name: 'Kaas', qty: 1, cents: 1800, table: false }];
    bon = (await call('POST', '/api/bons', input({ lines, totalCents: 1800 }))).body;
    url = `/api/b/${bon.token}`;
    const anna = await enter(1);
    expect(finished(bon)).toBe(false);
    await tap(anna, 0, [1]);
    await pay(anna);
    expect(finished(await bonNow())).toBe(false);
    await call('POST', `/api/bons/${bon.id}/groups/${anna}/state`, { state: 'paid' });
    expect(finished(await bonNow())).toBe(true);
  });

  it('gives a piece and pays for it in one go, or does neither', async () => {
    const give = (who: number) =>
      call('POST', `/api/bons/${bon.id}/give`, {
        lineId: bon.lines[WINE]!.id,
        personId: bon.people[who]!.id,
      });
    expect((await give(0)).body.error).toBe('bad'); // to themselves
    expect((await bonNow()).claims).toEqual([]);
    expect((await give(1)).body.claims).toMatchObject([{ slot: 0, treat: true }]);
    expect((await give(2)).body.error).toBe('picked');
  });

  it('gives what is left to someone who already paid, and asks only for that', async () => {
    const [couple, cees] = [await enter(1, 2), await enter(3)];
    const assign = (line: number, ...who: number[]) =>
      call('POST', `/api/bons/${bon.id}/assign`, {
        lineId: bon.lines[line]!.id,
        personIds: who.map((i) => bon.people[i]!.id),
      });
    const groupOf = (b: BonView, id: string) => b.groups.find((g) => g.id === id)!;
    await pay(couple);
    // They are looking at this amount right now.
    expect((await assign(BEER, 1)).body.error).toBe('locked');
    await call('POST', `/api/bons/${bon.id}/groups/${couple}/state`, { state: 'paid' });
    // One of the couple shares a beer with Cees, who is still picking.
    const shared = (await assign(BEER, 1, 3)).body;
    expect(groupOf(shared, couple)).toMatchObject({
      state: 'pending',
      paidCents: 2500,
      amountCents: 2734,
    });
    expect(groupOf(shared, cees).state).toBe('picking');
    expectComplete(shared);
    // To the owner, also after their own part was settled.
    const jordan = await enter(0);
    await pay(jordan);
    expect(groupOf((await assign(BEER, 0)).body, jordan)).toMatchObject({
      state: 'paid',
      amountCents: 1717,
    });
    await assign(BEER, 3);
    expect((await assign(BEER, 3)).body.error).toBe('picked');
    expectComplete(await bonNow());
  });

  it('can always change the title', async () => {
    const anna = await enter(1);
    await pay(anna);
    const b = (await call('PUT', `/api/bons/${bon.id}/title`, { title: 'Kerst bij oma' })).body;
    expect([b.title, b.groups.find((g) => g.id === anna)!.state]).toEqual([
      'Kerst bij oma',
      'pending',
    ]);
  });

  it('checks every spelling of an API address', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/%61pi/bons',
      payload: input(),
      headers: { origin: 'https://evil.example' },
    });
    expect(res.statusCode).toBe(403);
    const { headers } = await app.inject({
      url: '/%61pi/bons',
      headers: { 'x-test-owner': 'jordan@example.com' },
    });
    expect(headers['cache-control']).toBe('private, no-store');
    expect(headers['x-ratelimit-limit']).toBe('900');
  });

  it.each([
    {
      currency: 'EUR',
      kind: 'iban',
      typed: 'nl91 abna 0417 1643 00',
      wrong: 'NL91 ABNA 0417 1643 01',
      shown: 'NL91 ABNA 0417 1643 00',
    },
    {
      currency: 'AUD',
      kind: 'payid',
      typed: '+61 412 345 678',
      wrong: '0412 345 67',
      shown: '0412 345 678',
    },
  ])('shows an account only on a bill in $currency, once an amount is fixed', async (account) => {
    const { currency, kind, typed, wrong, shown } = account;
    const as = 'eva@example.com';
    const save = (value: string, name: string) =>
      call('PUT', '/api/me', { ways: [{ kind, value, name }] }, as);
    const share = (over: object) =>
      call('POST', '/api/bons', input({ payUrl: '', currency, ...over }), as);
    expect((await save(wrong, 'E. Jansen')).status).toBe(400);
    expect((await save(typed, ' ')).status).toBe(400);
    expect((await save(typed, 'E. Jansen')).status).toBe(200);
    expect((await share({ currency: 'CHF' })).body.ways).toEqual([]);

    bon = (await share({})).body;
    url = `/api/b/${bon.token}`;
    const anna = await enter(1);
    const seen = await call('GET', `${url}?group=${anna}`);
    expect(seen.body).toMatchObject({ currency, ways: [] });
    const cents = owed(bon, [bon.people[1]!.id]);
    const paid = (await call('POST', `${url}/${anna}/pay`, { cents })).body;
    expect(paid.ways).toEqual([expect.objectContaining({ kind, shown, name: 'E. Jansen' })]);
    // The other owner's bills know nothing of it.
    const other = await call('POST', '/api/bons', input({ payUrl: '', currency }));
    expect(other.body.ways).toEqual([]);
  });

  it('offers the currencies an owner uses and is paid in, the latest first', async () => {
    const as = 'eva@example.com';
    const currencies = async (ways: object[]) =>
      (await call<{ currencies: string[] }>('PUT', '/api/me', { ways }, as)).body.currencies;
    const bunq = { kind: 'link', value: 'https://bunq.me/eva', name: '' };
    const revolut = { kind: 'link', value: 'https://revolut.me/eva', name: '' };
    const payid = { kind: 'payid', value: '0412 345 678', name: 'E. Jansen' };
    await call('POST', '/api/bons', input({ currency: 'CHF', payUrl: '' }), as);
    expect((await currencies([revolut]))[0]).toBe('CHF');
    expect(await currencies([bunq])).toEqual(['EUR']);
    expect((await currencies([bunq, payid])).toSorted()).toEqual(['AUD', 'EUR']);
  });

  it('changes the currency of a bill only while nothing is fixed', async () => {
    expect(bon.currency).toBe('EUR');
    for (const currency of ['JPY', 'XYZ'])
      expect((await call('POST', '/api/bons', input({ currency }))).status).toBe(400);
    const { body } = await call('POST', '/api/bons', input({ currency: 'AUD', payUrl: '' }));
    const edit = (over: object) =>
      call('PUT', `/api/bons/${body.id}`, { ...input(), payUrl: '', ...over });
    expect((await edit({})).body.currency).toBe('AUD');
    expect((await edit({ currency: 'EUR' })).body.currency).toBe('EUR');
    url = `/api/b/${body.token}`;
    bon = (await call('GET', `/api/bons/${body.id}`)).body;
    const anna = await enter(1);
    await call('POST', `${url}/${anna}/pay`, { cents: owed(bon, [bon.people[1]!.id]) });
    expect((await edit({ currency: 'AUD' })).body.error).toBe('locked');
  });

  it('rejects invalid payment links and keeps bills with old bad links readable', async () => {
    const { savePaymentMethods } = await import('./bons');
    const invalid = { kind: 'link' as const, value: 'https://example.com:abc/pay', name: '' };
    expect((await call('PUT', '/api/me', { ways: [invalid] })).status).toBe(400);
    savePaymentMethods(owners[0]!, [invalid]);
    expect((await call('GET', '/api/bons')).status).toBe(200);
    expect((await call('GET', url)).status).toBe(200);
    expect((await bonNow()).ways.map((w) => w.value)).not.toContain(invalid.value);
    expect((await call('PUT', '/api/me', { ways: [] })).status).toBe(200);
  });

  it('checks one-off links on create, edit, replacement and read', async () => {
    const wrong = input({ currency: 'AUD' });
    expect((await call('POST', '/api/bons', wrong)).status).toBe(400);
    const path = `/api/bons/${bon.id}`;
    expect((await call('PUT', path, wrong)).status).toBe(400);
    const { sqlite } = await import('./db');
    sqlite.prepare("UPDATE receipt SET currency='AUD' WHERE id=?").run(bon.id);
    expect((await call('PUT', `${path}/pay-url`, { payUrl: bon.payUrl })).status).toBe(400);
    expect((await bonNow()).ways.map((w) => w.value)).not.toContain(bon.payUrl);
    expect((await call('PUT', `${path}/pay-url`, { payUrl: '' })).status).toBe(200);
  });

  it('refuses writes from another site', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `${url}/join`,
      payload: { personIds: ['x'] },
      headers: { origin: 'https://evil.example' },
    });
    expect(res.statusCode).toBe(403);
  });
});

it('keeps shared top-ups intact when cancellation would change another fixed share', async () => {
  const groups = [await enter(1), await enter(2)];
  const state = (g: string, state: string) =>
    call('POST', `/api/bons/${bon.id}/groups/${g}/state`, { state });
  for (const g of groups) {
    await pay(g);
    expect((await state(g, 'paid')).status).toBe(200);
  }
  const shared = await call('POST', `/api/bons/${bon.id}/assign`, {
    lineId: bon.lines[WINE]!.id,
    personIds: bon.people.slice(1, 3).map((p) => p.id),
  });
  expect(shared.status).toBe(200);
  const cancel = () => call('POST', `${url}/${groups[0]}/reopen`);
  expect((await cancel()).body.error).toBe('locked');
  const confirmed = await state(groups[1]!, 'paid');
  expect(confirmed.status).toBe(200);
  expect((await cancel()).body.error).toBe('locked');
  expect((await state(groups[0]!, 'picking')).body.error).toBe('locked');
  expect(await bonNow()).toEqual(confirmed.body);
  expectComplete(confirmed.body);
  expectComplete((await state(groups[0]!, 'paid')).body);
});

it('gives each owner a stable, private draft scope', async () => {
  const scope = async (as: string) =>
    (await call<{ draftScope: string }>('GET', '/api/me', undefined, as)).body.draftScope;
  const first = await scope(owners[0]!);
  expect(first).toMatch(/^[\w-]{43}$/);
  expect(await scope(owners[0]!)).toBe(first);
  expect(await scope(owners[1]!)).not.toBe(first);
});

describe('notifications', () => {
  const phone = (name: string, language = 'en') => ({
    endpoint: `https://web.push.apple.com/${name}`,
    keys: { p256dh: 'BPublic_key', auth: 'secret-1' },
    language,
  });
  const listen = (input: object, as?: string) => call('PUT', '/api/notifications', input, as);
  const [jordan, eva] = owners;
  /** Anna and Bram have a fixed amount of € 25.00 together. */
  const ready = async () => {
    const group = await enter(1, 2);
    await pay(group);
    return group;
  };
  const current = async (group: string) => (await bonNow()).groups.find((g) => g.id === group)!;
  const report = async (group: string, event: string, revision?: number) =>
    call(
      'POST',
      `${url}/${group}/${event}?revision=${revision ?? (await current(group)).revision}`,
    );
  const say = (group: string) => report(group, 'said-paid');
  const titles = () => sent.map((s) => s.notification.title);

  beforeEach(async () => {
    refuse.status = 0;
    for (const as of [jordan, eva])
      for (const name of ['phone', 'tablet'])
        await call('DELETE', '/api/notifications', { endpoint: phone(name).endpoint }, as);
    sent.length = 0;
  });

  it('tells the owner once that a guest says they paid', async () => {
    await listen(phone('phone'), jordan);
    await listen(phone('tablet', 'nl'), jordan);
    const group = await ready();
    expect(sent).toEqual([]);
    const said = await say(group);
    expect(said.body.groups.find((g) => g.id === group)).toMatchObject({
      state: 'pending',
      saidPaid: true,
    });
    await say(group);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(titles()).toEqual([
      'Anna and Bram paid €25.00',
      'Anna en Bram hebben €\u00a025,00 betaald',
    ]);
    expect(sent[0]?.notification).toMatchObject({
      body: 'Kerst. Check your bank.',
      navigate: `${ORIGIN}/${bon.id}`,
    });
  });

  it('resets payment reports and reminders when the owner covers an item', async () => {
    const group = await enter(1);
    await tap(group, WINE, [1]);
    await pay(group);
    await say(group);
    const old = await current(group);
    expect(old.saidPaid).toBe(true);
    const result = await call('POST', `/api/bons/${bon.id}/treat`, {
      lineId: bon.lines[WINE]!.id,
      personIds: [bon.people[1]!.id],
      on: true,
    });
    expect(result.status).toBe(200);
    expect(await current(group)).toMatchObject({
      amountCents: 1250,
      saidPaid: false,
      revision: old.revision + 1,
    });
    expect((await report(group, 'said-paid', old.revision)).body.error).toBe('changed');
    await listen(phone('phone'));
    await say(group);
    expect(titles()).toEqual(['Anna paid €12.50']);
  });

  it('ignores late reports after reopening even at the same amount', async () => {
    const group = await ready();
    const old = await current(group);
    await call('POST', `${url}/${group}/reopen`);
    await pay(group);
    await report(group, 'went-to-pay', old.revision);
    const { findPaymentReminders } = await import('./bons');
    expect(findPaymentReminders(Date.now() + 360000)).toEqual([]);
    expect((await report(group, 'said-paid', old.revision)).body.error).toBe('changed');
    expect((await current(group)).saidPaid).toBe(false);
  });

  it('tells nobody else, and nothing to an owner who did not ask', async () => {
    await listen(phone('phone'), eva);
    await say(await ready());
    expect(sent).toEqual([]);
  });

  it('guesses after five minutes, unless the guest already said it', async () => {
    const { findPaymentReminders } = await import('./bons');
    const { sendPaymentNotice } = await import('./notices');
    await listen(phone('phone'), jordan);
    const later = Date.now() + 6 * 60_000;
    const guess = (now?: number) => Promise.all(findPaymentReminders(now).map(sendPaymentNotice));

    const group = await ready();
    await guess(later);
    expect(sent, 'they never went to pay').toEqual([]);
    await report(group, 'went-to-pay');
    await guess();
    expect(sent, 'too soon').toEqual([]);
    await guess(later);
    await guess(later);
    await say(group);
    expect(titles()).toEqual(['Did Anna and Bram pay €25.00?']);

    // Another amount is another payment.
    await call('POST', `${url}/${group}/reopen`);
    await tap(group, WINE, [1, 2]);
    await pay(group);
    const again = (await bonNow()).groups.find((g) => g.id === group);
    expect(again).toMatchObject({ state: 'pending', saidPaid: false });
    await report(group, 'went-to-pay');
    await say(group);
    await guess(later);
    expect(titles().slice(1)).toEqual(['Anna and Bram paid €61.00']);
  });

  it('sends only to the push services of browsers', async () => {
    const bad = [
      'http://web.push.apple.com/x',
      'https://192.168.1.1/x',
      'https://push.apple.com.evil.example/x',
      'https://web.push.apple.com@evil.example/x',
      'https://evil.example/https://web.push.apple.com/x',
    ];
    for (const endpoint of bad)
      expect((await listen({ ...phone('phone'), endpoint })).status, endpoint).toBe(400);
    expect((await listen(phone('phone'), 'stranger@example.com')).status).toBe(401);
  });

  it('forgets a phone that took its permission back', async () => {
    await listen(phone('phone'), jordan);
    refuse.status = 410;
    await say(await ready());
    refuse.status = 0;
    bon = (await call('POST', '/api/bons', input())).body;
    url = `/api/b/${bon.token}`;
    await say(await ready());
    expect(sent).toEqual([]);
  });

  it('only believes someone who has something to pay', async () => {
    const group = await enter(1);
    expect((await say(group)).body.error).toBe('locked');
  });
});
