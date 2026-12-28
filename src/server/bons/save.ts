import { randomBytes, randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { BonInput } from '../../shared/api';
import { anyLocked } from '../../shared/split';
import { config } from '../config';
import { db } from '../db';
import { fail } from '../errors';
import { claim, line, payerGroup, person, receipt } from '../schema';
import { dropEmptyGroups, settleOwner } from './groups';
import { rememberPayUrl, transferTo } from './payment';
import { byId, type Owner } from './read';

export const save = (id: string | null, input: BonInput, owner: Owner) =>
  db.transaction(
    () => {
      const before = id ? byId(id) : null;
      if (before && anyLocked(before)) throw fail('locked');
      const unique = (ids: string[]) => new Set(ids).size === ids.length;
      if (!unique(input.lines.map((l) => l.id)) || !unique(input.people.map((p) => p.id)))
        throw fail('bad');
      if (input.people.filter((p) => p.owner).length > 1) throw fail('bad');
      const open = input.publish || !!before?.open;
      const currency = input.currency ?? before?.currency ?? config.currencies[0]!;
      if (!config.currencies.includes(currency) && currency !== before?.currency) throw fail('bad');
      if (open) {
        if (
          !input.lines.length ||
          input.lines.reduce((n, l) => n + l.cents, 0) !== input.totalCents
        )
          throw fail('sum');
        if (!input.people.some((p) => !p.owner)) throw fail('bad');
        if (!input.payUrl && !transferTo(owner.email, currency)) throw fail('bad');
        rememberPayUrl(owner.email, input.payUrl);
      }
      // Only the owner's own part can be fixed here; it is worked out again below, whoever is left in it.
      if (before)
        db.update(payerGroup)
          .set({ state: 'picking', amountCents: null, paidCents: 0 })
          .where(eq(payerGroup.receiptId, before.id))
          .run();
      const bonId = id ?? randomUUID();
      const { title, totalCents, payUrl } = input;
      const head = { title, totalCents, currency, payUrl, open };
      if (before) db.update(receipt).set(head).where(eq(receipt.id, bonId)).run();
      else
        db.insert(receipt)
          .values({
            id: bonId,
            token: randomBytes(16).toString('base64url'),
            createdAt: new Date().toISOString(),
            ownerEmail: owner.email,
            ownerName: owner.name,
            ...head,
          })
          .run();

      // New rows get fresh ids, so nobody can point at another bon's rows. Existing rows keep theirs, and their claims.
      const oldLines = new Map(before?.lines.map((l) => [l.id, l]));
      for (const l of oldLines.values())
        if (!input.lines.some((n) => n.id === l.id)) db.delete(line).where(eq(line.id, l.id)).run();
      for (const [position, l] of input.lines.entries()) {
        const row = {
          position,
          name: l.name,
          qty: l.cents < 0 ? 1 : l.qty,
          cents: l.cents,
          forTable: l.table,
        };
        const old = oldLines.get(l.id);
        if (!old) {
          db.insert(line)
            .values({ id: randomUUID(), receiptId: bonId, ...row })
            .run();
          continue;
        }
        db.update(line).set(row).where(eq(line.id, l.id)).run();
        const stale = before!.claims.filter(
          (c) => c.lineId === l.id && (l.table || c.slot >= row.qty),
        );
        for (const c of stale)
          db.delete(claim)
            .where(and(eq(claim.lineId, l.id), eq(claim.slot, c.slot)))
            .run();
      }
      const oldPeople = new Set(before?.people.map((p) => p.id));
      for (const p of oldPeople)
        if (!input.people.some((n) => n.id === p)) db.delete(person).where(eq(person.id, p)).run();
      for (const [position, p] of input.people.entries()) {
        const row = { position, name: p.name, color: p.color, owner: p.owner };
        if (oldPeople.has(p.id)) db.update(person).set(row).where(eq(person.id, p.id)).run();
        else
          db.insert(person)
            .values({ id: randomUUID(), receiptId: bonId, ...row })
            .run();
      }
      if (before) dropEmptyGroups(before);
      // Nobody left to pay for a treat.
      if (!input.people.some((p) => p.owner))
        for (const c of before?.claims.filter((x) => x.treat) ?? [])
          db.update(claim).set({ treat: false }).where(eq(claim.lineId, c.lineId)).run();
      settleOwner(byId(bonId));
      return byId(bonId);
    },
    { behavior: 'immediate' },
  );

/** Always possible: it changes nobody's amount. */
export function rename(id: string, title: string) {
  db.update(receipt).set({ title }).where(eq(receipt.id, id)).run();
  return byId(id);
}

export function remove(id: string) {
  if (!db.delete(receipt).where(eq(receipt.id, id)).run().changes) throw fail('gone');
}
