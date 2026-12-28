import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { BonView } from '../../shared/api';
import { hasPicks, members, owed } from '../../shared/split';
import { db } from '../db';
import { payerGroup, person } from '../schema';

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
