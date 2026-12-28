import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import type { BonView } from '../../shared/api';
import {
  dueCents,
  type GroupState,
  members,
  owed,
  type Person,
  personState,
  settledByItself,
  slotPeople,
  slotsOf,
  toppedUp,
} from '../../shared/split';
import { db } from '../db';
import { fail } from '../errors';
import { claim, payerGroup, person } from '../schema';
import { dropEmptyGroups } from './groups';
import { byId, byToken, groupOf, guestView, isMine } from './read';

/** Says "this is us". Choosing people who already pay together returns their existing group. */
export const join = (token: string, personIds: string[], ownerEmail?: string) =>
  db.transaction(
    () => {
      const b = byToken(token);
      const chosen = b.people.filter((p) => personIds.includes(p.id));
      if (!chosen.length || chosen.length !== new Set(personIds).size) throw fail('gone');
      const first = chosen[0]!.groupId;
      if (first && chosen.every((p) => p.groupId === first)) {
        const fixed = b.groups.find((g) => g.id === first)!.state !== 'picking';
        if (fixed || members(b, first).length === chosen.length) return { groupId: first };
      }
      // The owner's part is done without anyone checking it, so only they can add someone to it.
      if (
        chosen.length > 1 &&
        chosen.some((p) => p.owner) &&
        !(ownerEmail && isMine(b.id, ownerEmail))
      )
        throw fail('owner');
      // A fixed group stays together: whoever is left behind would keep an amount that is no longer theirs.
      const free = (p: Person) =>
        personState(b, p) === 'picking' ||
        (settledByItself(b, p.groupId) &&
          members(b, p.groupId!).every((other) => chosen.includes(other)));
      if (!chosen.every(free)) throw fail('taken');
      const groupId = randomUUID();
      db.insert(payerGroup).values({ id: groupId, receiptId: b.id, state: 'picking' }).run();
      db.update(person)
        .set({ groupId })
        .where(
          inArray(
            person.id,
            chosen.map((p) => p.id),
          ),
        )
        .run();
      dropEmptyGroups(b);
      return { groupId };
    },
    { behavior: 'immediate' },
  );

/** Fixes the amount. The owner has already paid the restaurant, so their group is done at once. */
export const pay = (token: string, groupId: string, cents: number) =>
  db.transaction(
    () => {
      const b = byToken(token);
      if (groupOf(b, groupId).state === 'picking') {
        const who = members(b, groupId);
        const amountCents = owed(
          b,
          who.map((p) => p.id),
        );
        if (amountCents !== cents) throw fail('changed');
        const isOwner = who.some((p) => p.owner);
        const treats = b.claims.some((c) => c.treat && who.some((p) => p.id === c.personId));
        if (amountCents <= 0 && !isOwner && !treats) throw fail('nothing');
        db.update(payerGroup)
          .set({ state: isOwner || amountCents <= 0 ? 'paid' : 'pending', amountCents })
          .where(eq(payerGroup.id, groupId))
          .run();
      }
      return guestView(byToken(token), groupId);
    },
    { behavior: 'immediate' },
  );

export const claimsOf = (b: BonView, groupId: string) =>
  inArray(
    claim.personId,
    members(b, groupId).map((p) => p.id),
  );

/** Something forgotten after paying: free pieces only, and only the difference is still to pay. */
export const topUp = (token: string, groupId: string, picks: { lineId: string; slot: number }[]) =>
  db.transaction(
    () => {
      const b = byToken(token);
      const g = groupOf(b, groupId);
      const who = members(b, groupId);
      // The owner has nothing to send; they just change their choice.
      if (g.state !== 'paid' || who.some((p) => p.owner)) throw fail('locked');
      db.update(claim).set({ extra: false }).where(claimsOf(b, groupId)).run();
      for (const { lineId, slot } of picks) {
        const l = b.lines.find((x) => x.id === lineId);
        if (!l || l.table || !slotsOf(l).includes(slot)) throw fail('gone');
        if (slotPeople(b, l, slot).length) throw fail('locked');
        for (const p of who)
          db.insert(claim)
            .values({ lineId, slot, personId: p.id, extra: true })
            .onConflictDoNothing()
            .run();
      }
      const paidCents = g.amountCents ?? 0;
      const amountCents = owed(
        byToken(token),
        who.map((p) => p.id),
      );
      if (amountCents <= paidCents) throw fail('nothing');
      db.update(payerGroup)
        .set({ state: 'pending', amountCents, paidCents })
        .where(eq(payerGroup.id, groupId))
        .run();
      return guestView(byToken(token), groupId);
    },
    { behavior: 'immediate' },
  );

/** Back to choosing. A top-up that has not come in is only taken off; what was paid before stays paid. */
export function reopen(b: BonView, g: BonView['groups'][number]) {
  if (g.state === 'pending' && toppedUp(b, g.id)) {
    db.delete(claim)
      .where(and(claimsOf(b, g.id), eq(claim.extra, true)))
      .run();
    db.update(payerGroup)
      .set({ state: 'paid', amountCents: g.paidCents, paidCents: 0 })
      .where(eq(payerGroup.id, g.id))
      .run();
    return;
  }
  db.update(claim).set({ extra: false }).where(claimsOf(b, g.id)).run();
  db.update(payerGroup)
    .set({ state: 'picking', amountCents: null, paidCents: 0 })
    .where(eq(payerGroup.id, g.id))
    .run();
}

export const guestReopen = (token: string, groupId: string) =>
  db.transaction(
    () => {
      const b = byToken(token);
      const isOwner = members(b, groupId).some((p) => p.owner);
      const g = groupOf(b, groupId);
      if (g.state === 'paid' && !isOwner) throw fail('locked');
      reopen(b, g);
      return guestView(byToken(token), groupId);
    },
    { behavior: 'immediate' },
  );

/** The owner's own tick, and both ways back: "not received after all" and "let them pick again". */
export const setState = (
  id: string,
  groupId: string,
  { state, cents }: { state: GroupState; cents?: number },
) =>
  db.transaction(
    () => {
      const b = byId(id);
      const g = groupOf(b, groupId);
      if (state !== 'picking' && g.state === 'picking') throw fail('locked');
      if (state === 'pending' && members(b, groupId).some((p) => p.owner)) throw fail('bad');
      if (state === 'paid' && cents !== undefined && cents !== dueCents(g)) throw fail('changed');
      if (state === 'picking') reopen(b, g);
      else db.update(payerGroup).set({ state }).where(eq(payerGroup.id, groupId)).run();
      return byId(id);
    },
    { behavior: 'immediate' },
  );
