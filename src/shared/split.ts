// Who owes what. All money is integer cents, and shares always add up to the exact price.

export type GroupState = 'picking' | 'pending' | 'paid';
export type Line = { id: string; name: string; qty: number; cents: number; table: boolean };
export type Person = {
  id: string;
  name: string;
  color: number;
  owner: boolean;
  groupId: string | null;
};
/** paidCents: what had already come in before the latest top-up. */
export type Group = {
  id: string;
  state: GroupState;
  amountCents: number | null;
  paidCents: number;
  /** They told the owner that they paid. Whether it came in is for the owner to see. */
  saidPaid: boolean;
  revision: number;
};
/** treat: this person had it, but the owner pays their part. */
type Claim = {
  lineId: string;
  slot: number;
  personId: string;
  treat: boolean /** Added after paying. */;
  extra: boolean;
};
export type Bill = { lines: Line[]; people: Person[]; groups: Group[]; claims: Claim[] };

/** Part `index` of `cents` divided into `parts`; leftover cents go to the first parts. */
export function part(cents: number, parts: number, index: number): number {
  const base = Math.trunc(cents / parts);
  const rest = Math.abs(cents % parts);
  return base + (index < rest ? Math.sign(cents) : 0);
}

/** Everyone on one slot, in the bill's fixed order of people. */
export function slotPeople(bill: Bill, line: Line, slot: number): Person[] {
  if (line.table) return bill.people;
  const ids = new Set(
    bill.claims.filter((c) => c.lineId === line.id && c.slot === slot).map((c) => c.personId),
  );
  return bill.people.filter((p) => ids.has(p.id));
}

/** Whether one of these people is on this piece. */
export const hasSlot = (bill: Bill, line: Line, slot: number, personIds: string[]) =>
  slotPeople(bill, line, slot).some((p) => personIds.includes(p.id));

export const slotsOf = (line: Line) =>
  Array.from({ length: line.table ? 1 : line.qty }, (_, i) => i);
export const slotCents = (line: Line, slot: number) =>
  line.table ? line.cents : part(line.cents, line.qty, slot);

export const isTreat = (bill: Bill, line: Line, slot: number, personId: string) =>
  bill.claims.some(
    (c) => c.treat && c.lineId === line.id && c.slot === slot && c.personId === personId,
  );

/** The people whose part of this line the owner pays. */
export const treated = (bill: Bill, line: Line) =>
  line.table
    ? []
    : bill.people.filter((p) => slotsOf(line).some((s) => isTreat(bill, line, s, p.id)));

/** What these people together owe for one line. A treat keeps the same parts; only who pays changes. */
export function lineShare(bill: Bill, line: Line, personIds: string[]): number {
  let sum = 0;
  const owner = bill.people.find((p) => p.owner);
  for (const slot of slotsOf(line)) {
    const on = slotPeople(bill, line, slot);
    on.forEach((p, i) => {
      const payer = owner && isTreat(bill, line, slot, p.id) ? owner.id : p.id;
      if (personIds.includes(payer)) sum += part(slotCents(line, slot), on.length, i);
    });
  }
  return sum;
}

export const owed = (bill: Bill, personIds: string[]) =>
  bill.lines.reduce((sum, line) => sum + lineShare(bill, line, personIds), 0);

export const members = (bill: Bill, groupId: string) =>
  bill.people.filter((p) => p.groupId === groupId);

export const personState = (bill: Bill, p: Person): GroupState =>
  bill.groups.find((g) => g.id === p.groupId)?.state ?? 'picking';

/** They had already paid and then added something. */
export const toppedUp = (bill: Bill, groupId: string) =>
  bill.claims.some(
    (c) => c.extra && bill.people.some((p) => p.id === c.personId && p.groupId === groupId),
  );
/** What a fixed group still has to send, or sent last. */
export const dueCents = (g: Group) => (g.amountCents ?? 0) - g.paidCents;
/** What has come in from a group so far. */
export const receivedCents = (g: Group) =>
  g.state === 'paid' ? (g.amountCents ?? 0) : g.paidCents;

/** A slot is fixed as soon as one person on it has a fixed amount. */
export const slotLocked = (bill: Bill, line: Line, slot: number) =>
  !line.table && slotPeople(bill, line, slot).some((p) => personState(bill, p) !== 'picking');

export const slotPaid = (bill: Bill, line: Line, slot: number) => {
  const on = slotPeople(bill, line, slot);
  return on.length > 0 && on.every((p) => personState(bill, p) === 'paid');
};
export const linePaid = (bill: Bill, line: Line) =>
  slotsOf(line).every((s) => slotPaid(bill, line, s));

/** False when everything is for everyone, such as one plain amount: then people only pay. */
export const hasPicks = (bill: Bill) => bill.lines.some((l) => !l.table);

/** Without picks the owner's part settles by itself, so it does not stand in the way of a change. */
export const settledByItself = (bill: Bill, groupId: string | null) =>
  !hasPicks(bill) && bill.people.some((p) => p.owner && p.groupId === groupId);

export const anyLocked = (bill: Bill) =>
  bill.groups.some((g) => g.state !== 'picking' && !settledByItself(bill, g.id));

export const unclaimed = (bill: Bill) =>
  bill.lines.flatMap((line) =>
    slotsOf(line)
      .filter((slot) => !slotPeople(bill, line, slot).length)
      .map((slot) => ({ line, slot })),
  );
export const unclaimedCents = (bill: Bill) =>
  unclaimed(bill).reduce((n, u) => n + slotCents(u.line, u.slot), 0);

/** Everything is taken and paid. Someone who owes nothing has nothing to wait for. */
export const finished = (bill: Bill) =>
  bill.lines.length > 0 &&
  !unclaimed(bill).length &&
  // Older bills may have lost a shared top-up after another payer confirmed their share.
  bill.groups.reduce((sum, g) => sum + receivedCents(g), 0) >=
    bill.lines.reduce((sum, line) => sum + line.cents, 0) &&
  bill.people.every(
    (p) =>
      personState(bill, p) === 'paid' ||
      (personState(bill, p) === 'picking' && owed(bill, [p.id]) <= 0),
  );
