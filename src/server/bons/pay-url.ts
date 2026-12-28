import { eq } from 'drizzle-orm';
import { isBunq } from '../../shared/pay-link';
import { db } from '../db';
import { fail } from '../errors';
import { ownerSetting, receipt } from '../schema';
import { byId } from './read';

export const defaultPayUrl = (email: string) =>
  db.select().from(ownerSetting).where(eq(ownerSetting.email, email)).get()?.payUrl ?? '';

/** What the owner chose in their settings; empty means they want none. */
export function setDefaultPayUrl(email: string, payUrl: string) {
  db.insert(ownerSetting)
    .values({ email, payUrl })
    .onConflictDoUpdate({ target: ownerSetting.email, set: { payUrl } })
    .run();
}

/** The first personal bunq link is kept, as long as nothing was chosen; a Tikkie is for one bill. */
export function rememberPayUrl(email: string, payUrl: string) {
  if (isBunq(payUrl)) db.insert(ownerSetting).values({ email, payUrl }).onConflictDoNothing().run();
}

export function setPayUrl(id: string, payUrl: string, email: string) {
  const b = byId(id);
  if (b.open && !payUrl) throw fail('bad');
  rememberPayUrl(email, payUrl);
  db.update(receipt).set({ payUrl }).where(eq(receipt.id, id)).run();
  return byId(id);
}
