import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { PaymentMethod } from '../shared/ways';
import { config } from './config';
import { db, sqlite } from './db';
import { ownerSetting, receipt } from './schema';

function loadKey() {
  let hex = config.bankKey;
  if (hex === undefined) {
    const file = join(dirname(config.database), 'bank.key');
    if (!existsSync(file)) {
      if (
        db
          .select({ email: ownerSetting.email })
          .from(ownerSetting)
          .where(isNotNull(ownerSetting.bankDetails))
          .get()
      )
        throw new Error('Missing bank.key. Restore the original key or configure BANK_KEY.');
      writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
    }
    hex = readFileSync(file, 'utf8').trim();
  }
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('BANK_KEY must be 32 random bytes in hex');
  return Buffer.from(hex, 'hex');
}

const key = loadKey();
const context = (email: string) => Buffer.from(`bon:bank:v1:${email}`);

/** One authenticated record per owner. */
export function encryptWays(email: string, ways: PaymentMethod[]) {
  if (!ways.length) return null;
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(context(email));
  const body = cipher.update(JSON.stringify(ways), 'utf8');
  return `v1:${Buffer.concat([nonce, body, cipher.final(), cipher.getAuthTag()]).toString('base64')}`;
}

type SingleIban = { iban: string; accountName: string };
/** Until 1.4 an owner had one IBAN, and a payment link that was not encrypted. */
const fromIban = ({ iban, accountName }: SingleIban): PaymentMethod[] =>
  iban ? [{ kind: 'iban', value: iban, name: accountName }] : [];
const fromLink = (payUrl: string): PaymentMethod[] =>
  payUrl ? [{ kind: 'link', value: payUrl, name: '' }] : [];

export function decryptWays(email: string, value: string | null): PaymentMethod[] {
  if (value === null) return [];
  try {
    if (!value.startsWith('v1:')) throw new Error();
    const data = Buffer.from(value.slice(3), 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAAD(context(email));
    decipher.setAuthTag(data.subarray(-16));
    const plain = Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
    const stored: PaymentMethod[] | SingleIban = JSON.parse(plain.toString('utf8'));
    return Array.isArray(stored) ? stored : fromIban(stored);
  } catch {
    throw new Error(
      'Cannot authenticate saved bank details. Check BANK_KEY or restore the original bank.key and database.',
    );
  }
}

/** Checks the key before serving requests or moving bills, and brings older rows up to date. */
export function migrateWays() {
  const migrated = db.transaction(
    () => {
      let changed = false;
      for (const row of db.select().from(ownerSetting).all()) {
        const { email, payUrl, bankDetails } = row;
        const saved = decryptWays(email, bankDetails);
        if (bankDetails !== null && (row.iban || row.accountName))
          throw new Error('Conflicting bank details after downgrade');
        if (!payUrl && !row.iban && !row.accountName) continue;
        const ways = [...fromLink(payUrl), ...(bankDetails === null ? fromIban(row) : saved)];
        db.update(ownerSetting)
          .set({ payUrl: '', iban: '', accountName: '', bankDetails: encryptWays(email, ways) })
          .where(eq(ownerSetting.email, email))
          .run();
        // Bills had a copy of the usual link; now only a link of their own is kept with them.
        if (payUrl)
          db.update(receipt)
            .set({ payUrl: '' })
            .where(and(eq(receipt.ownerEmail, email), eq(receipt.payUrl, payUrl)))
            .run();
        changed = true;
      }
      return changed;
    },
    { behavior: 'immediate' },
  );
  if (migrated) sqlite.pragma('wal_checkpoint(TRUNCATE)');
}
