import { and, desc, eq, gte } from 'drizzle-orm';
import { present } from '../../shared/way-formats';
import { currencyOf, type PayWay, suits, type Way } from '../../shared/ways';
import { decryptWays, encryptWays } from '../bank';
import { config } from '../config';
import { db } from '../db';
import { fail } from '../errors';
import { ownerSetting, receipt } from '../schema';
import { byId } from './read';

export function waysOf(email: string): Way[] {
  const row = db.select().from(ownerSetting).where(eq(ownerSetting.email, email)).get();
  return decryptWays(email, row?.bankDetails ?? null);
}
export function saveWays(email: string, ways: Way[]) {
  const bankDetails = encryptWays(email, ways);
  db.insert(ownerSetting)
    .values({ email, payUrl: '', bankDetails })
    .onConflictDoUpdate({ target: ownerSetting.email, set: { bankDetails } })
    .run();
}

const YEAR = 365 * 24 * 60 * 60 * 1000;
/** What this owner's bills can be in: what they used this past year, and what they are paid in. */
export function currenciesOf(email: string): string[] {
  const ways = waysOf(email);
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
    .filter((currency) => !ways.length || ways.some((way) => suits(way, currency)));
  const paid = ways.map(currencyOf).filter((currency) => currency !== undefined);
  const all = new Set([...used, ...paid]);
  return all.size ? [...all] : [config.currency];
}

/** How guests can pay this bill: its own link first, then the owner's links, then their accounts. */
export function payWays(bill: { ownerEmail: string; payUrl: string; currency: string }): PayWay[] {
  const own = waysOf(bill.ownerEmail).filter((way) => suits(way, bill.currency));
  const isLink = (way: Way) => way.kind === 'link';
  const links = own.filter(isLink);
  const link: Way = { kind: 'link', value: bill.payUrl, name: '' };
  if (bill.payUrl && suits(link, bill.currency)) links.unshift(link);
  return [...links, ...own.filter((way) => !isLink(way))].map(present);
}

export function checkBillLink(payUrl: string, currency: string) {
  if (payUrl && !suits({ kind: 'link', value: payUrl, name: '' }, currency)) throw fail('bad');
}

export function setPayUrl(id: string, payUrl: string) {
  checkBillLink(payUrl, byId(id).currency);
  db.update(receipt).set({ payUrl }).where(eq(receipt.id, id)).run();
  return byId(id);
}
