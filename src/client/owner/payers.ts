import type { BonView } from '../../shared/api';
import {
  dueCents,
  type GroupState,
  owed,
  type Person,
  personState,
  receivedCents,
  toppedUp,
} from '../../shared/split';

export type Payer = {
  key: string;
  groupId: string | null;
  people: Person[];
  state: GroupState;
  cents: number /** Paid before something was added. */;
  before: number | null;
  received: number;
  saidPaid: boolean;
};

export function payers(bon: BonView): Payer[] {
  const seen = new Set<string>();
  const rows: Payer[] = [];
  for (const p of bon.people) {
    const key = p.groupId ?? p.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const people = p.groupId ? bon.people.filter((x) => x.groupId === p.groupId) : [p];
    const g = bon.groups.find((x) => x.id === p.groupId);
    rows.push({
      key,
      groupId: p.groupId,
      people,
      state: personState(bon, p),
      cents:
        g?.state === 'pending'
          ? dueCents(g)
          : (g?.amountCents ??
            owed(
              bon,
              people.map((x) => x.id),
            )),
      before: g?.state === 'pending' && toppedUp(bon, g.id) ? g.paidCents : null,
      received: g ? receivedCents(g) : 0,
      saidPaid: !!g?.saidPaid,
    });
  }
  const order = { pending: 0, picking: 1, paid: 2 };
  return rows.sort((a, b) => order[a.state] - order[b.state]);
}
