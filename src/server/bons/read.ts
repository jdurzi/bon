import { and, asc, desc, eq } from 'drizzle-orm';
import type { BonSummary, BonView, KnownNames } from '../../shared/api';
import { finished, personState } from '../../shared/split';
import { db } from '../db';
import { fail } from '../errors';
import { claim, line, payerGroup, person, receipt } from '../schema';
import { guestPaymentMethods } from './payment';

type Row = typeof receipt.$inferSelect;

function load(r: Row): BonView {
  const lines = db
    .select()
    .from(line)
    .where(eq(line.receiptId, r.id))
    .orderBy(asc(line.position))
    .all();
  return {
    id: r.id,
    title: r.title,
    totalCents: r.totalCents,
    currency: r.currency,
    open: r.open,
    payUrl: r.payUrl,
    ways: guestPaymentMethods(r),
    ownerName: r.ownerName,
    token: r.token,
    lines: lines.map((l) => ({
      id: l.id,
      name: l.name,
      qty: l.qty,
      cents: l.cents,
      table: l.forTable,
    })),
    people: db
      .select({
        id: person.id,
        name: person.name,
        color: person.color,
        owner: person.owner,
        groupId: person.groupId,
      })
      .from(person)
      .where(eq(person.receiptId, r.id))
      .orderBy(asc(person.position))
      .all(),
    groups: db
      .select({
        id: payerGroup.id,
        state: payerGroup.state,
        amountCents: payerGroup.amountCents,
        paidCents: payerGroup.paidCents,
        revision: payerGroup.revision,
        saidPaid: payerGroup.saidPaid,
      })
      .from(payerGroup)
      .where(eq(payerGroup.receiptId, r.id))
      .all(),
    claims: db
      .select({
        lineId: claim.lineId,
        slot: claim.slot,
        personId: claim.personId,
        treat: claim.treat,
        extra: claim.extra,
      })
      .from(claim)
      .innerJoin(line, eq(line.id, claim.lineId))
      .where(eq(line.receiptId, r.id))
      .all(),
  };
}

export type Owner = { email: string; name: string };

/** Every owner route with a bon id passes here first; someone else's bon looks like none at all. */
export const isMine = (id: string, email: string) =>
  !!db
    .select({ id: receipt.id })
    .from(receipt)
    .where(and(eq(receipt.id, id), eq(receipt.ownerEmail, email)))
    .get();

export function byId(id: string): BonView {
  const r = db.select().from(receipt).where(eq(receipt.id, id)).get();
  if (!r) throw fail('gone');
  return load(r);
}

/** The bon behind a guest link, once it is shared. Send it to a guest through guestView. */
export function byToken(token: string): BonView {
  const r = db
    .select()
    .from(receipt)
    .where(and(eq(receipt.token, token), eq(receipt.open, true)))
    .get();
  if (!r) throw fail('gone');
  return load(r);
}

/** What a guest may see: never the token, and where to pay only once their amount is fixed. */
export function guestView(b: BonView, groupId?: string): BonView {
  const { token: _token, ...rest } = b;
  const mine = b.groups.find((g) => g.id === groupId);
  const fixed = !!mine && mine.state !== 'picking';
  return { ...rest, payUrl: '', ways: fixed ? b.ways : [] };
}

export const groupOf = (b: BonView, groupId: string) => {
  const g = b.groups.find((x) => x.id === groupId);
  if (!g) throw fail('gone');
  return g;
};

export function list(email: string): BonSummary[] {
  return db
    .select()
    .from(receipt)
    .where(eq(receipt.ownerEmail, email))
    .orderBy(desc(receipt.createdAt))
    .all()
    .map((r) => {
      const b = load(r);
      const states = b.people.map((p) => personState(b, p));
      return {
        id: r.id,
        title: r.title,
        totalCents: r.totalCents,
        currency: r.currency,
        open: r.open,
        createdAt: r.createdAt,
        paid: states.filter((s) => s === 'paid').length,
        pending: states.filter((s) => s === 'pending').length,
        people: b.people.length,
        finished: finished(b),
      };
    });
}

/** People from this owner's bills, latest first. */
export function knownNames(email: string): KnownNames {
  const rows = db
    .select({ name: person.name, bon: receipt.id })
    .from(person)
    .innerJoin(receipt, eq(receipt.id, person.receiptId))
    .where(and(eq(person.owner, false), eq(receipt.ownerEmail, email)))
    .orderBy(desc(receipt.createdAt), asc(person.position))
    .all();
  return {
    all: [...new Set(rows.map((r) => r.name))].slice(0, 20),
    last: rows.filter((r) => r.bon === rows[0]?.bon).map((r) => r.name),
  };
}
