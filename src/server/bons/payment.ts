import { and, eq } from 'drizzle-orm';
import type { Transfer } from '../../shared/api';
import { isPersonal } from '../../shared/pay-link';
import { finished } from '../../shared/split';
import { decryptBank, encryptBank } from '../bank';
import { db } from '../db';
import { fail } from '../errors';
import { ownerSetting, receipt } from '../schema';
import { byId } from './read';

type Settings = { payUrl: string; iban: string; accountName: string };

export function settings(email: string): Settings {
  const row = db.select().from(ownerSetting).where(eq(ownerSetting.email, email)).get();
  return { payUrl: row?.payUrl ?? '', ...decryptBank(email, row?.bankDetails ?? null) };
}
/** What the owner chose in their settings; empty means they want none. */
export function saveSettings(email: string, chosen: Settings) {
  const waiting = () =>
    db
      .select({ id: receipt.id })
      .from(receipt)
      .where(and(eq(receipt.ownerEmail, email), eq(receipt.open, true), eq(receipt.payUrl, '')))
      .all()
      .some(({ id }) => !finished(byId(id)));
  // Without a link, people need the account to pay to.
  if (!chosen.iban && waiting()) throw fail('iban');
  const stored = { payUrl: chosen.payUrl, bankDetails: encryptBank(email, chosen) };
  db.insert(ownerSetting)
    .values({ email, ...stored })
    .onConflictDoUpdate({ target: ownerSetting.email, set: stored })
    .run();
}
export function transferTo(email: string): Transfer | null {
  const { iban, accountName } = settings(email);
  return iban ? { iban, name: accountName } : null;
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
