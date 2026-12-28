import { and, eq, inArray } from 'drizzle-orm';
import type { BonView } from '../../shared/api';
import {
  type Line,
  members,
  owed,
  type Person,
  personState,
  slotLocked,
  slotPeople,
  slotsOf,
  toppedUp,
} from '../../shared/split';
import { db } from '../db';
import { fail } from '../errors';
import { claim, payerGroup } from '../schema';
import { fixExtra, followOwner, hasOwner, startExtra } from './groups';
import { byId, byToken, groupOf, guestView } from './read';
import { UNHEARD } from './said';

export type ClaimChange = {
  lineId: string;
  slot: number;
  personIds: string[];
  on: boolean;
  free?: boolean;
};

const freeSlot = (b: BonView, line: Line) =>
  slotsOf(line).find((s) => !slotPeople(b, line, s).length);

function changeClaim(b: BonView, c: ClaimChange) {
  const l = b.lines.find((x) => x.id === c.lineId);
  if (!l || l.table || !slotsOf(l).includes(c.slot)) throw fail('gone');
  const who = b.people.filter((p) => c.personIds.includes(p.id));
  if (who.length !== new Set(c.personIds).size) throw fail('gone');
  const slot = c.on && c.free ? freeSlot(b, l) : c.slot;
  if (slot === undefined) throw fail('picked');
  if (slotLocked(b, l, slot) || who.some((p) => personState(b, p) !== 'picking'))
    throw fail('locked');
  for (const p of who) {
    if (c.on)
      db.insert(claim).values({ lineId: l.id, slot, personId: p.id }).onConflictDoNothing().run();
    else
      db.delete(claim)
        .where(and(eq(claim.lineId, l.id), eq(claim.slot, slot), eq(claim.personId, p.id)))
        .run();
  }
}

export const guestClaim = (token: string, groupId: string, c: ClaimChange) =>
  db.transaction(
    () => {
      const b = byToken(token);
      groupOf(b, groupId);
      const mine = members(b, groupId).map((p) => p.id);
      if (!c.personIds.every((p) => mine.includes(p))) throw fail('bad');
      // What the owner pays for is theirs to take away, or it would silently vanish from both.
      if (
        !c.on &&
        b.claims.some(
          (x) =>
            x.treat &&
            x.lineId === c.lineId &&
            x.slot === c.slot &&
            c.personIds.includes(x.personId),
        )
      )
        throw fail('locked');
      changeClaim(b, c);
      followOwner(byToken(token));
      return guestView(byToken(token), groupId);
    },
    { behavior: 'immediate' },
  );

export const ownerClaim = (id: string, c: ClaimChange) =>
  db.transaction(
    () => {
      changeClaim(byId(id), c);
      followOwner(byId(id));
      return byId(id);
    },
    { behavior: 'immediate' },
  );

/** The owner gives a free piece to people, also when they had already paid: then only this is left to pay. */
export const assign = (
  id: string,
  { lineId, personIds }: { lineId: string; personIds: string[] },
) =>
  db.transaction(
    () => {
      const b = byId(id);
      const l = b.lines.find((x) => x.id === lineId);
      const who = b.people.filter((p) => personIds.includes(p.id));
      if (!l || l.table || who.length !== new Set(personIds).size) throw fail('gone');
      const slot = freeSlot(b, l);
      if (slot === undefined) throw fail('picked');
      // Someone who is about to pay is looking at an amount that has to stay as it is.
      if (who.some((p) => personState(b, p) === 'pending')) throw fail('locked');
      const paid = b.groups.filter(
        (g) =>
          g.state === 'paid' &&
          who.some((p) => p.groupId === g.id && !p.owner) &&
          !hasOwner(b, g.id),
      );
      for (const g of paid) startExtra(b, g);
      for (const p of who)
        db.insert(claim)
          .values({ lineId, slot, personId: p.id, extra: paid.some((g) => g.id === p.groupId) })
          .run();
      const after = byId(id);
      for (const g of paid) fixExtra(after, g);
      followOwner(after);
      return byId(id);
    },
    { behavior: 'immediate' },
  );

/** Takes a free piece for someone and pays for it, in one go. */
export const give = (id: string, { lineId, personId }: { lineId: string; personId: string }) =>
  db.transaction(
    () => {
      changeClaim(byId(id), { lineId, slot: 0, personIds: [personId], on: true, free: true });
      return setTreat(id, { lineId, personIds: [personId], on: true });
    },
    { behavior: 'immediate' },
  );

/** Paid something, or done without owing anything? Only the first can no longer change. */
const isSettled = (b: BonView, p: Person) =>
  personState(b, p) === 'paid' && !!b.groups.find((g) => g.id === p.groupId)?.amountCents;

/** The owner pays for what someone else had. Amounts that were already fixed are worked out again. */
export const setTreat = (id: string, t: { lineId: string; personIds: string[]; on: boolean }) =>
  db.transaction(
    () => {
      const b = byId(id);
      const owner = b.people.find((p) => p.owner);
      const who = b.people.filter((p) => t.personIds.includes(p.id));
      if (!owner || !who.length || who.length !== new Set(t.personIds).size) throw fail('gone');
      if (who.some((p) => p.owner || (p.groupId && p.groupId === owner.groupId))) throw fail('bad');
      if (who.some((p) => isSettled(b, p) || (p.groupId && toppedUp(b, p.groupId))))
        throw fail('locked');
      const mine = and(
        eq(claim.lineId, t.lineId),
        inArray(
          claim.personId,
          who.map((p) => p.id),
        ),
      );
      if (
        !b.lines.some((l) => l.id === t.lineId) ||
        !db.update(claim).set({ treat: t.on }).where(mine).run().changes
      )
        throw fail('gone');
      const after = byId(id);
      for (const groupId of new Set([owner, ...who].map((p) => p.groupId))) {
        const g = after.groups.find((x) => x.id === groupId);
        if (!g || g.state === 'picking') continue;
        const amountCents = owed(
          after,
          members(after, g.id).map((p) => p.id),
        );
        db.update(payerGroup)
          .set({
            ...(amountCents !== g.amountCents ? UNHEARD : {}),
            amountCents,
            state: amountCents <= 0 || g.id === owner.groupId ? 'paid' : 'pending',
          })
          .where(eq(payerGroup.id, g.id))
          .run();
      }
      return byId(id);
    },
    { behavior: 'immediate' },
  );
