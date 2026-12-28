import { z } from 'zod';
import { isIban, tidyIban } from './iban';
import type { Bill } from './split';

/** For people who would rather make a transfer themselves. */
export type Transfer = { iban: string; name: string };

/** What a page needs. payUrl and transfer are only there for the owner and once someone's amount is fixed. */
export type BonView = Bill & {
  id: string;
  title: string;
  totalCents: number;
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
  open: boolean;
  createdAt: string;
  paid: number;
  pending: number;
  people: number;
  finished: boolean;
};
export type Me = {
  name: string;
  payUrl: string;
  iban: string;
  accountName: string;
  photos: boolean;
  canSignOut: boolean;
};
/** Who the owner is when there is no provider: there is only one. */
export const SINGLE_OWNER = 'owner@bon.local';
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
export const settingsInput = z
  .object({
    payUrl: payUrlInput,
    iban: z.string().transform(tidyIban),
    accountName: z.string().trim().max(70),
  })
  // Banks compare the name with the account, so one does not go without the other.
  .refine((s) => (s.iban ? isIban(s.iban) && s.accountName : true));
export const bonInput = z.object({
  title: z.string().trim().min(1).max(60),
  totalCents: cents,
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
