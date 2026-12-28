// Keeps the bills with their owner when the way to sign in changes, and in the currency they were made in.

import { eq, notInArray } from 'drizzle-orm';
import { SINGLE_OWNER } from '../shared/single-owner';
import { decryptWays, encryptWays, migrateWays } from './bank';
import { config } from './config';
import { db } from './db';
import { ownerSetting, pushSubscription, receipt, user } from './schema';

function move(from: string, to: string) {
  if (from === to) return;
  db.update(receipt).set({ ownerEmail: to }).where(eq(receipt.ownerEmail, from)).run();
  db.delete(pushSubscription).where(eq(pushSubscription.ownerEmail, from)).run();
  // Settings the new owner already has win.
  const has = db.select().from(ownerSetting).where(eq(ownerSetting.email, to)).get();
  if (has) db.delete(ownerSetting).where(eq(ownerSetting.email, from)).run();
  else {
    const row = db.select().from(ownerSetting).where(eq(ownerSetting.email, from)).get();
    if (!row) return;
    const bankDetails = encryptWays(to, decryptWays(from, row.bankDetails));
    db.update(ownerSetting)
      .set({ email: to, bankDetails })
      .where(eq(ownerSetting.email, from))
      .run();
  }
}

export function settleOwners() {
  migrateWays();
  db.transaction(() => {
    const { signIn, currency } = config;
    db.update(receipt).set({ currency }).where(eq(receipt.currency, '')).run();
    if (signIn.method === 'oidc') {
      const [first] = signIn.emails;
      if (first && first !== '*') move(SINGLE_OWNER, first);
      // Whoever may no longer sign in hears nothing anymore either.
      if (!signIn.emails.includes('*'))
        db.delete(pushSubscription)
          .where(notInArray(pushSubscription.ownerEmail, signIn.emails))
          .run();
      // The password no longer counts, so neither does anyone still signed in with it.
      db.delete(user).where(eq(user.email, SINGLE_OWNER)).run();
      return;
    }
    // Back to one owner: only when it is clear whose bills these are.
    const owners = db.selectDistinct({ email: receipt.ownerEmail }).from(receipt).all();
    if (owners.length === 1 && owners[0]) move(owners[0].email, SINGLE_OWNER);
  });
}
