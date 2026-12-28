import { and, desc, eq, gte } from 'drizzle-orm';
import { present } from '../../shared/way-formats';
import {
  currencyOf,
  type PaymentMethod,
  type PresentedPaymentMethod,
  supportsCurrency,
} from '../../shared/ways';
import { decryptWays, encryptWays } from '../bank';
import { config } from '../config';
import { db } from '../db';
import { fail } from '../errors';
import { ownerSetting, receipt } from '../schema';
import { byId } from './read';

export function getPaymentMethods(email: string): PaymentMethod[] {
  const row = db.select().from(ownerSetting).where(eq(ownerSetting.email, email)).get();
  return decryptWays(email, row?.bankDetails ?? null);
}
export function savePaymentMethods(email: string, ways: PaymentMethod[]) {
  const bankDetails = encryptWays(email, ways);
  db.insert(ownerSetting)
    .values({ email, payUrl: '', bankDetails })
    .onConflictDoUpdate({ target: ownerSetting.email, set: { bankDetails } })
    .run();
}

const YEAR = 365 * 24 * 60 * 60 * 1000;
/** What this owner's bills can be in: what they used this past year, and what they are paid in. */
export function currenciesOf(email: string, ways: PaymentMethod[]): string[] {
  const used = db
    .select({ currency: receipt.currency })
    .from(receipt)
    .where(
      and(
        eq(receipt.ownerEmail, email),
        gte(receipt.createdAt, new Date(Date.now() - YEAR).toISOString()),
      ),
    )
    .orderBy(desc(receipt.createdAt))
    .all()
    .map((r) => r.currency)
    .filter((currency) => !ways.length || ways.some((way) => supportsCurrency(way, currency)));
  const paid = ways.map(currencyOf).filter((currency) => currency !== undefined);
  const all = new Set([...used, ...paid]);
  return all.size ? [...all] : [config.currency];
}

/** How guests can pay this bill: its own link first, then the owner's links, then their accounts. */
export function guestPaymentMethods(bill: {
  ownerEmail: string;
  payUrl: string;
  currency: string;
}): PresentedPaymentMethod[] {
  const own = getPaymentMethods(bill.ownerEmail).filter((way) =>
    supportsCurrency(way, bill.currency),
  );
  const isLink = (way: PaymentMethod) => way.kind === 'link';
  const links = own.filter(isLink);
  const link = billLink(bill.payUrl, bill.currency);
  if (link) links.unshift(link);
  return [...links, ...own.filter((way) => !isLink(way))].map(present);
}

function billLink(value: string, currency: string) {
  const method: PaymentMethod = { kind: 'link', value, name: '' };
  return value && supportsCurrency(method, currency) ? method : null;
}

export function checkBillLink(payUrl: string, currency: string) {
  if (payUrl && !billLink(payUrl, currency)) throw fail('bad');
}

export function setPayUrl(id: string, payUrl: string) {
  checkBillLink(payUrl, byId(id).currency);
  db.update(receipt).set({ payUrl }).where(eq(receipt.id, id)).run();
  return byId(id);
}
