import { z } from 'zod';
import { formats } from './account-formats';
import type { AccountKind, Accounts, Transfer } from './accounts';
import type { Bill } from './split';

/** What a page needs. payUrl and transfer are only there for the owner and once someone's amount is fixed. */
export type BonView = Bill & {
  id: string;
  title: string;
  totalCents: number;
  currency: string;
  open: boolean;
  payUrl: string;
  transfer: Transfer | null;
  ownerName: string;
  token?: string;
};
export type BonSummary = {
  id: string;
  title: string;
  totalCents: number;
  currency: string;
  open: boolean;
  createdAt: string;
  paid: number;
  pending: number;
  people: number;
  finished: boolean;
};
export type Me = {
  draftScope: string;
  name: string;
  payUrl: string;
  accounts: Accounts;
  photos: boolean;
  canSignOut: boolean;
};
/** People from earlier bills, and everyone who was on the latest one. */
export type KnownNames = { all: string[]; last: string[] };
export type SignInInfo =
  { method: 'oidc'; provider: string; name?: string } | { method: 'password' } | { method: 'none' };

/** Error codes the client translates. */
export type ErrorCode =
  | 'auth'
  | 'gone'
  | 'locked'
  | 'taken'
  | 'picked'
  | 'changed'
  | 'owner'
  | 'iban'
  | 'sum'
  | 'nothing'
  | 'bad'
  | 'busy'
  | 'photo'
  | 'rate'
  | 'server';

const id = z.string().min(1).max(64);
const cents = z.number().int().min(-10_000_000).max(10_000_000);
export const payUrlInput = z.union([
  z.literal(''),
  z
    .string()
    .trim()
    .max(500)
    .refine((s) => URL.canParse(s) && new URL(s).protocol === 'https:'),
]);
/** Banks compare or show the name, so an account does not go without one. */
const accountInput = (kind: AccountKind) =>
  z
    .object({
      value: z.string().max(255).transform(formats[kind].tidy).refine(formats[kind].isValid),
      name: z.string().trim().min(1).max(140),
    })
    .optional();
export const settingsInput = z.object({
  payUrl: payUrlInput,
  accounts: z.object({
    iban: accountInput('iban'),
    payid: accountInput('payid'),
  } satisfies Record<AccountKind, unknown>),
});
export const bonInput = z.object({
  title: z.string().trim().min(1).max(60),
  totalCents: cents,
  /** Without one, a new bill gets the first of the settings. */
  currency: z.string().length(3).optional(),
  payUrl: payUrlInput,
  publish: z.boolean(),
  lines: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(80),
        qty: z.number().int().min(1).max(50),
        cents,
        table: z.boolean(),
      }),
    )
    .max(200),
  people: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(30),
        color: z.number().int().min(0).max(11),
        owner: z.boolean(),
      }),
    )
    .max(30),
});
export type BonInput = z.infer<typeof bonInput>;
export const joinInput = z.object({ personIds: z.array(id).min(1).max(8) });
/** free: any piece nobody has yet; the server picks one, so two people never get the same by accident. */
export const claimInput = z.object({
  lineId: id,
  slot: z.number().int().min(0).max(49),
  personIds: z.array(id).min(1).max(30),
  on: z.boolean(),
  free: z.boolean().optional(),
});
export const assignInput = z.object({ lineId: id, personIds: z.array(id).min(1).max(30) });
export const titleInput = z.object({ title: z.string().trim().min(1).max(60) });
export const giveInput = z.object({ lineId: id, personId: id });
/** cents: the amount on screen. When it is no longer right, nothing is fixed. */
export const payInput = z.object({ cents });
export const topUpInput = z.object({
  picks: z
    .array(z.object({ lineId: id, slot: z.number().int().min(0).max(49) }))
    .min(1)
    .max(200),
});
export const treatInput = z.object({
  lineId: id,
  personIds: z.array(id).min(1).max(8),
  on: z.boolean(),
});
export const stateInput = z.object({
  state: z.enum(['picking', 'pending', 'paid']),
  cents: cents.optional(),
});
