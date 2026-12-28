import { describe, expect, it } from 'vitest';
import { type Bill, finished, linePaid, owed, part, slotLocked, unclaimedCents } from './split';
import { randomFrom } from './test-random';

const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    color: i,
    owner: i === 0,
    groupId: `g${i}`,
  }));
const bill = (over: Partial<Bill>): Bill => {
  const p = over.people ?? people(3);
  return {
    lines: [],
    claims: [],
    people: p,
    groups: [...new Set(p.map((x) => x.groupId!))].map((id) => ({
      id,
      state: 'picking' as const,
      amountCents: null,
      paidCents: 0,
      revision: 0,
      saidPaid: false,
    })),
    ...over,
  };
};
const line = (id: string, cents: number, qty = 1, table = false) => ({
  id,
  name: id,
  cents,
  qty,
  table,
});
const claim = (lineId: string, person: number, slot = 0) => ({
  lineId,
  slot,
  personId: `p${person}`,
  treat: false,
  extra: false,
});

describe('split', () => {
  it('gives leftover cents to the first parts, also for discounts', () => {
    expect([0, 1, 2].map((i) => part(1000, 3, i))).toEqual([334, 333, 333]);
    expect([0, 1, 2].map((i) => part(-1000, 3, i))).toEqual([-334, -333, -333]);
  });
  it('counts a couple as two people on a shared bottle', () => {
    const p = people(3);
    p[1]!.groupId = 'g0';
    const b = bill({
      people: p,
      lines: [line('wine', 3600)],
      claims: [0, 1, 2].map((i) => claim('wine', i)),
    });
    expect(owed(b, ['p0', 'p1'])).toBe(2400);
    expect(owed(b, ['p2'])).toBe(1200);
  });
  it('splits a table line over everyone without any claims', () => {
    const b = bill({ lines: [line('tip', 2500, 1, true)] });
    expect(b.people.map((x) => owed(b, [x.id]))).toEqual([834, 833, 833]);
    expect(unclaimedCents(b)).toBe(0);
  });
  it('locks a slot when one sharer is fixed, and clears it only when all have paid', () => {
    const b = bill({ lines: [line('wine', 3600)], claims: [claim('wine', 0), claim('wine', 1)] });
    b.groups[0]!.state = 'paid';
    expect(slotLocked(b, b.lines[0]!, 0)).toBe(true);
    expect(linePaid(b, b.lines[0]!)).toBe(false);
    b.groups[1]!.state = 'paid';
    expect(linePaid(b, b.lines[0]!)).toBe(true);
    b.groups[0]!.amountCents = 1800;
    b.groups[1]!.amountCents = 1800;
    // The third person had nothing, so there is nothing to wait for.
    expect(finished(b)).toBe(true);
  });
  it('keeps an older underpaid bill open even if every payer is marked paid', () => {
    const b = bill({ people: people(2), lines: [line('dinner', 3000, 1, true)] });
    for (const g of b.groups) Object.assign(g, { state: 'paid', amountCents: 1500 });
    b.groups[0]!.amountCents = 1000;
    expect(finished(b)).toBe(false);
  });
  it('always adds up to the total', () => {
    const rnd = randomFrom(7);
    for (let run = 0; run < 500; run++) {
      const n = 2 + rnd(9);
      const lines = Array.from({ length: 1 + rnd(25) }, (_, i) =>
        line(`l${i}`, rnd(20000) - 2000, 1 + rnd(6), rnd(5) === 0),
      );
      const claims = lines.flatMap((l) =>
        l.table
          ? []
          : Array.from({ length: l.qty }, (_, s) =>
              people(n)
                .filter((_, i) => i === s % n || rnd(3) === 0)
                .map((p) => ({
                  lineId: l.id,
                  slot: s,
                  personId: p.id,
                  treat: rnd(4) === 0,
                  extra: false,
                })),
            ).flat(),
      );
      const b = bill({ people: people(n), lines, claims });
      expect(b.people.reduce((sum, p) => sum + owed(b, [p.id]), 0)).toBe(
        lines.reduce((sum, l) => sum + l.cents, 0),
      );
    }
  });
});
