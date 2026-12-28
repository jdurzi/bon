import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import type { BonView } from '../../shared/api';
import { type Group, hasPicks, members, owed } from '../../shared/split';
import { db } from '../db';
import { fail } from '../errors';
import { claim, payerGroup, person } from '../schema';
import { UNHEARD } from './said';

export function dropEmptyGroups(b: BonView) {
  const used = new Set(
    db
      .select({ g: person.groupId })
      .from(person)
      .where(eq(person.receiptId, b.id))
      .all()
      .map((r) => r.g),
  );
  for (const g of b.groups)
    if (!used.has(g.id)) db.delete(payerGroup).where(eq(payerGroup.id, g.id)).run();
}

/** With nothing to pick, the owner has nothing left to do. */
export function settleOwner(b: BonView) {
  const o = b.people.find((p) => p.owner);
  if (!o || !b.open) return;
  const group = b.groups.find((g) => g.id === o.groupId);
  if (hasPicks(b)) return;
  const amountCents = owed(
    b,
    (group ? members(b, group.id) : [o]).map((p) => p.id),
  );
  if (group)
    return void db
      .update(payerGroup)
      .set({ state: 'paid', amountCents })
      .where(eq(payerGroup.id, group.id))
      .run();
  const id = randomUUID();
  db.insert(payerGroup).values({ id, receiptId: b.id, state: 'paid', amountCents }).run();
  db.update(person).set({ groupId: id }).where(eq(person.id, o.id)).run();
}

/** The owner's amount follows what they pay for others, also after it was fixed. */
export function followOwner(b: BonView) {
  const o = b.people.find((p) => p.owner);
  const g = b.groups.find((x) => x.id === o?.groupId);
  if (!g || g.state === 'picking') return;
  const amountCents = owed(
    b,
    members(b, g.id).map((p) => p.id),
  );
  if (amountCents !== g.amountCents)
    db.update(payerGroup).set({ amountCents }).where(eq(payerGroup.id, g.id)).run();
}

export const hasOwner = (b: BonView, groupId: string) => members(b, groupId).some((p) => p.owner);

/** Something is added after paying. What was added the time before is ordinary from now on. */
export const startExtra = (b: BonView, g: Group) =>
  db
    .update(claim)
    .set({ extra: false })
    .where(
      inArray(
        claim.personId,
        members(b, g.id).map((p) => p.id),
      ),
    )
    .run();
/** Only the difference is left to pay. Pass the bill as it is with the extra on it. */
export function fixExtra(after: BonView, before: Group) {
  const paidCents = before.amountCents ?? 0;
  const amountCents = owed(
    after,
    members(after, before.id).map((p) => p.id),
  );
  if (amountCents <= paidCents) throw fail('nothing');
  db.update(payerGroup)
    .set({ state: 'pending', amountCents, paidCents, ...UNHEARD })
    .where(eq(payerGroup.id, before.id))
    .run();
}
