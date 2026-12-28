import { and, eq } from 'drizzle-orm';
import { formats } from '../../shared/account-formats';
import { type Accounts, kindFor, type Transfer } from '../../shared/accounts';
import { isPersonal } from '../../shared/pay-link';
import { finished } from '../../shared/split';
import { decryptBank, encryptBank } from '../bank';
import { db } from '../db';
import { fail } from '../errors';
import { ownerSetting, receipt } from '../schema';
import { byId } from './read';

type Settings = { payUrl: string; accounts: Accounts };

export function settings(email: string): Settings {
  const row = db.select().from(ownerSetting).where(eq(ownerSetting.email, email)).get();
  return { payUrl: row?.payUrl ?? '', accounts: decryptBank(email, row?.bankDetails ?? null) };
}
/** What the owner chose in their settings; empty means they want none. */
export function saveSettings(email: string, chosen: Settings) {
  const waiting = () =>
    db
      .select({ id: receipt.id, currency: receipt.currency })
      .from(receipt)
      .where(and(eq(receipt.ownerEmail, email), eq(receipt.open, true), eq(receipt.payUrl, '')))
      .all()
      .some(({ id, currency }) => !chosen.accounts[kindFor(currency)] && !finished(byId(id)));
  // Without a link, people need the account to pay to.
  if (waiting()) throw fail('iban');
  const stored = { payUrl: chosen.payUrl, bankDetails: encryptBank(email, chosen.accounts) };
  db.insert(ownerSetting)
    .values({ email, ...stored })
    .onConflictDoUpdate({ target: ownerSetting.email, set: stored })
    .run();
}
/** The owner's account that suits a bill in this currency. */
export function transferTo(email: string, currency: string): Transfer | null {
  const kind = kindFor(currency);
  const account = settings(email).accounts[kind];
  return account ? { kind, name: account.name, ...formats[kind].present(account.value) } : null;
}

/** The first personal link is kept, as long as nothing was chosen; a Tikkie is for one bill. */
export function rememberPayUrl(email: string, payUrl: string) {
  if (isPersonal(payUrl))
    db.insert(ownerSetting).values({ email, payUrl }).onConflictDoNothing().run();
}

export function setPayUrl(id: string, payUrl: string, email: string) {
  const b = byId(id);
  if (b.open && !payUrl && !b.transfer) throw fail('bad');
  rememberPayUrl(email, payUrl);
  db.update(receipt).set({ payUrl }).where(eq(receipt.id, id)).run();
  return byId(id);
}
