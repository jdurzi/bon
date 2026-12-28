import { and, eq, isNotNull, lt, sql } from 'drizzle-orm';
import type { BonView } from '../../shared/api';
import { dueCents, members } from '../../shared/split';
import { db } from '../db';
import { fail } from '../errors';
import { payerGroup, receipt } from '../schema';
import { byId, byToken, groupOf, guestView } from './read';

/** said: the guest told us. guess: they went to pay and we heard nothing more. */
export type PaymentNotice = {
  kind: 'said' | 'guess';
  ownerEmail: string;
  bonId: string;
  groupId: string;
  title: string;
  names: string[];
  cents: number;
  currency: string;
};

/** For an amount nobody has said or heard anything about yet. */
export const UNHEARD = {
  revision: sql`${payerGroup.revision} + 1`,
  wentAt: null,
  saidPaid: false,
  told: false,
} as const;

/** Marks this payment as told, and gives the notice the first time. */
function once(kind: PaymentNotice['kind'], b: BonView, groupId: string): PaymentNotice | null {
  const first = db
    .update(payerGroup)
    .set({ told: true })
    .where(and(eq(payerGroup.id, groupId), eq(payerGroup.told, false)))
    .run().changes;
  if (!first) return null;
  const { ownerEmail } = db
    .select({ ownerEmail: receipt.ownerEmail })
    .from(receipt)
    .where(eq(receipt.id, b.id))
    .get()!;
  return {
    kind,
    ownerEmail,
    bonId: b.id,
    groupId,
    title: b.title,
    names: members(b, groupId).map((p) => p.name),
    cents: dueCents(groupOf(b, groupId)),
    currency: b.currency,
  };
}

/** The guest opened their bank, or copied where to send the money. */
export function wentToPay(token: string, groupId: string, revision: number) {
  const group = groupOf(byToken(token), groupId);
  if (group.state !== 'pending' || group.revision !== revision) return;
  db.update(payerGroup).set({ wentAt: Date.now() }).where(eq(payerGroup.id, groupId)).run();
}

export const sayPaid = (token: string, groupId: string, revision: number) =>
  db.transaction(
    () => {
      const b = byToken(token);
      const group = groupOf(b, groupId);
      if (group.revision !== revision) throw fail('changed');
      if (group.state !== 'pending') throw fail('locked');
      db.update(payerGroup).set({ saidPaid: true }).where(eq(payerGroup.id, groupId)).run();
      return { view: guestView(byToken(token), groupId), notice: once('said', b, groupId) };
    },
    { behavior: 'immediate' },
  );

const LONG_ENOUGH = 5 * 60_000;
/** Whoever went to pay a while ago has probably done so, also when they did not come back to say it. */
export const guessPaid = (now = Date.now()) =>
  db
    .select({ groupId: payerGroup.id, bonId: payerGroup.receiptId })
    .from(payerGroup)
    .where(
      and(
        eq(payerGroup.state, 'pending'),
        eq(payerGroup.told, false),
        isNotNull(payerGroup.wentAt),
        lt(payerGroup.wentAt, now - LONG_ENOUGH),
      ),
    )
    .all()
    .map(({ groupId, bonId }) => once('guess', byId(bonId), groupId))
    .filter((notice) => notice !== null);
