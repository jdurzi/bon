// Notifications for an owner who switched them on, on the phones where they are signed in.

import { createECDH, hkdfSync } from 'node:crypto';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { sendNotification, WebPushError } from 'web-push';
import type { PushInput } from '../shared/api';
import type { PaymentNotice } from './bons';
import { config } from './config';
import { db } from './db';
import { pushSubscription, session } from './schema';

/** Proves to push services that it is this Bon. Follows from the secret, so there is no file to keep. */
const keys = createECDH('prime256v1');
keys.setPrivateKey(Buffer.from(hkdfSync('sha256', config.secret, '', 'bon:push:v1', 32)));
export const pushKey = config.notifications ? keys.getPublicKey('base64url') : null;

/** Push services want an https address of the sender; on localhost there is none. */
const contact = config.origin.startsWith('https:') ? config.origin : 'https://example.com';

export function subscribe(ownerEmail: string, sessionId: string | null, input: PushInput) {
  const { endpoint, keys, language } = input;
  const row = { ownerEmail, sessionId, ...keys, language };
  db.insert(pushSubscription)
    .values({ endpoint, ...row })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: row })
    .run();
}
export function unsubscribe(ownerEmail: string, endpoint: string) {
  const { endpoint: address, ownerEmail: owner } = pushSubscription;
  db.delete(pushSubscription)
    .where(and(eq(address, endpoint), eq(owner, ownerEmail)))
    .run();
}

const texts = {
  en: {
    said: (who: string, amount: string) => `${who} paid ${amount}`,
    guess: (who: string, amount: string) => `Did ${who} pay ${amount}?`,
    check: (title: string) => `${title}. Check your bank.`,
  },
  nl: {
    said: (who: string, amount: string, many: boolean) =>
      `${who} ${many ? 'hebben' : 'heeft'} ${amount} betaald`,
    guess: (who: string, amount: string, many: boolean) =>
      `${many ? 'Hebben' : 'Heeft'} ${who} ${amount} betaald?`,
    check: (title: string) => `${title}. Kijk op je rekening.`,
  },
};

/** Both the service worker and Safari itself understand this message. */
function message(notice: PaymentNotice, language: 'en' | 'nl') {
  const t = texts[language];
  const who = new Intl.ListFormat(language, { type: 'conjunction' }).format(notice.names);
  const locale = config.numbers || { en: 'en-GB', nl: 'nl-NL' }[language];
  const style = { style: 'currency', currency: notice.currency } as const;
  const amount = new Intl.NumberFormat(locale, style).format(notice.cents / 100);
  return JSON.stringify({
    web_push: 8030,
    notification: {
      title: t[notice.kind](who, amount, notice.names.length > 1),
      body: t.check(notice.title),
      navigate: `${config.origin}/${notice.bonId}`,
      tag: notice.groupId,
      lang: language,
    },
  });
}

export async function sendPaymentNotice(notice: PaymentNotice) {
  if (!config.notifications) return;
  const rows = db
    .select({ to: pushSubscription })
    .from(pushSubscription)
    .leftJoin(session, eq(session.id, pushSubscription.sessionId))
    .where(
      and(
        eq(pushSubscription.ownerEmail, notice.ownerEmail),
        or(isNull(pushSubscription.sessionId), gt(session.expiresAt, new Date())),
      ),
    )
    .all();
  await Promise.all(
    rows.map(async ({ to: { endpoint, p256dh, auth, language } }) => {
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, message(notice, language), {
          vapidDetails: {
            subject: contact,
            publicKey: keys.getPublicKey('base64url'),
            privateKey: keys.getPrivateKey('base64url'),
          },
          TTL: 24 * 60 * 60,
          urgency: 'high',
          topic: notice.groupId.replaceAll('-', ''),
          timeout: 10_000,
        });
      } catch (error) {
        const status = error instanceof WebPushError ? error.statusCode : 0;
        // The phone took the permission back, or removed the app.
        if (status === 404 || status === 410) unsubscribe(notice.ownerEmail, endpoint);
        // The address of a phone is a secret, and part of the original error.
        else throw new Error(`Notification not sent: ${status || (error as Error).name}`);
      }
    }),
  );
}
