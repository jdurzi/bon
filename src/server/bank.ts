import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { eq, isNotNull } from 'drizzle-orm';
import { config } from './config';
import { db, sqlite } from './db';
import { ownerSetting } from './schema';

type Bank = { iban: string; accountName: string };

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

/** One authenticated record per owner. The payment link is stored separately. */
export function encryptBank(email: string, { iban, accountName }: Bank) {
  if (!iban && !accountName) return null;
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(context(email));
  const body = cipher.update(JSON.stringify({ iban, accountName }), 'utf8');
  return `v1:${Buffer.concat([nonce, body, cipher.final(), cipher.getAuthTag()]).toString('base64')}`;
}

export function decryptBank(email: string, value: string | null): Bank {
  if (value === null) return { iban: '', accountName: '' };
  try {
    if (!value.startsWith('v1:')) throw new Error();
    const data = Buffer.from(value.slice(3), 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAAD(context(email));
    decipher.setAuthTag(data.subarray(-16));
    const plain = Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
    return JSON.parse(plain.toString('utf8'));
  } catch {
    throw new Error(
      'Cannot authenticate saved bank details. Check BANK_KEY or restore the original bank.key and database.',
    );
  }
}

/** Validate the key before serving requests or moving accounts. Upgrade old rows atomically. */
export function migrateBankDetails() {
  const migrated = db.transaction(
    () => {
      let changed = false;
      for (const row of db.select().from(ownerSetting).all()) {
        if (row.bankDetails !== null) {
          decryptBank(row.email, row.bankDetails);
          if (row.iban || row.accountName)
            throw new Error('Conflicting bank details after downgrade');
        } else if (row.iban || row.accountName) {
          db.update(ownerSetting)
            .set({ bankDetails: encryptBank(row.email, row), iban: '', accountName: '' })
            .where(eq(ownerSetting.email, row.email))
            .run();
          changed = true;
        }
      }
      return changed;
    },
    { behavior: 'immediate' },
  );
  if (migrated) sqlite.pragma('wal_checkpoint(TRUNCATE)');
}
