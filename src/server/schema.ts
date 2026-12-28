import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// better-auth's standard SQLite tables.
const ts = (name: string) => integer(name, { mode: 'timestamp_ms' });
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: ts('created_at').notNull(),
  updatedAt: ts('updated_at').notNull(),
});
export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: ts('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: ts('created_at').notNull(),
  updatedAt: ts('updated_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});
export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: ts('access_token_expires_at'),
  refreshTokenExpiresAt: ts('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: ts('created_at').notNull(),
  updatedAt: ts('updated_at').notNull(),
});
export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at'),
  updatedAt: ts('updated_at'),
});

// Bon's own data. A slot is one piece of a line: "3 Bier" has slots 0, 1 and 2.
const cascade = { onDelete: 'cascade' } as const;
export const receipt = sqliteTable('receipt', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  title: text('title').notNull(),
  totalCents: integer('total_cents').notNull(),
  /** Filled in at the start for bills from before there was a choice; see owners.ts. */
  currency: text('currency').notNull().default(''),
  payUrl: text('pay_url').notNull(),
  open: integer('open', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  ownerEmail: text('owner_email').notNull().default(''),
  ownerName: text('owner_name').notNull().default(''),
});
/** How this owner wants to be paid: a link for the next bon, and an account for transfers. */
export const ownerSetting = sqliteTable('owner_setting', {
  email: text('email').primaryKey(),
  payUrl: text('pay_url').notNull(),
  bankDetails: text('bank_details'),
  // Read only during the upgrade from plaintext storage.
  iban: text('iban').notNull().default(''),
  accountName: text('account_name').notNull().default(''),
});
/** A phone or browser that gets this owner's notifications, for as long as it is signed in. */
export const pushSubscription = sqliteTable('push_subscription', {
  endpoint: text('endpoint').primaryKey(),
  ownerEmail: text('owner_email').notNull(),
  /** Empty when Bon has no sign-in. */
  sessionId: text('session_id').references(() => session.id, cascade),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  language: text('language', { enum: ['en', 'nl'] }).notNull(),
});
export const line = sqliteTable('line', {
  id: text('id').primaryKey(),
  receiptId: text('receipt_id')
    .notNull()
    .references(() => receipt.id, cascade),
  position: integer('position').notNull(),
  name: text('name').notNull(),
  qty: integer('qty').notNull(),
  cents: integer('cents').notNull(),
  forTable: integer('for_table', { mode: 'boolean' }).notNull(),
});
/** One or more people who pay together. */
export const payerGroup = sqliteTable('payer_group', {
  id: text('id').primaryKey(),
  receiptId: text('receipt_id')
    .notNull()
    .references(() => receipt.id, cascade),
  state: text('state', { enum: ['picking', 'pending', 'paid'] }).notNull(),
  amountCents: integer('amount_cents'),
  /** What had already come in when something was added after paying. */
  paidCents: integer('paid_cents').notNull().default(0),
  /** When they last went to their bank for this amount, in milliseconds. */
  wentAt: integer('went_at'),
  /** They say it has been paid; only the owner can see whether it came in. */
  revision: integer('revision').notNull().default(0),
  saidPaid: integer('said_paid', { mode: 'boolean' }).notNull().default(false),
  /** The owner has had a notification about this amount. */
  told: integer('told', { mode: 'boolean' }).notNull().default(false),
});
export const person = sqliteTable('person', {
  id: text('id').primaryKey(),
  receiptId: text('receipt_id')
    .notNull()
    .references(() => receipt.id, cascade),
  position: integer('position').notNull(),
  name: text('name').notNull(),
  color: integer('color').notNull(),
  owner: integer('owner', { mode: 'boolean' }).notNull(),
  groupId: text('group_id').references(() => payerGroup.id, { onDelete: 'set null' }),
});
export const claim = sqliteTable(
  'claim',
  {
    lineId: text('line_id')
      .notNull()
      .references(() => line.id, cascade),
    slot: integer('slot').notNull(),
    personId: text('person_id')
      .notNull()
      .references(() => person.id, cascade),
    treat: integer('treat', { mode: 'boolean' }).notNull().default(false),
    /** Added after paying, in the latest top-up. */
    extra: integer('extra', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.lineId, t.slot, t.personId] })],
);
