import { eq, sql } from 'drizzle-orm';
import type { GroupState } from '../../shared/split';
import { db } from '../db';
import { payerGroup } from '../schema';

// A report belongs to one fixed payment, even if a later payment costs the same.
const resetReport = {
  revision: sql`${payerGroup.revision} + 1`,
  wentAt: null,
  saidPaid: false,
  told: false,
};

const picking = { state: 'picking', amountCents: null, paidCents: 0 } as const;
type FixedPayment = {
  state: Exclude<GroupState, 'picking'>;
  amountCents?: number;
  paidCents?: number;
};

/** Call inside the transaction that changes the group's claims or payment. */
export function updatePayment(groupId: string, next: FixedPayment | 'picking') {
  const change = next === 'picking' ? picking : next;
  db.update(payerGroup)
    .set({ ...change, ...resetReport })
    .where(eq(payerGroup.id, groupId))
    .run();
}

export function resetBillPayments(billId: string) {
  db.update(payerGroup)
    .set({ ...picking, ...resetReport })
    .where(eq(payerGroup.receiptId, billId))
    .run();
}
