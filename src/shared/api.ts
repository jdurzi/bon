import { z } from 'zod';
import { isCurrency } from './money';
import { isLink } from './pay-link';
import type { Bill } from './split';
import { formats } from './way-formats';
import type { PaymentMethod, PresentedPaymentMethod } from './ways';

/** What a page needs. Guests only see the ways to pay once their amount is fixed. */
export type BonView = Bill & {
  id: string;
  title: string;
  totalCents: number;
  currency: string;
  open: boolean;
  /** A link for this bill only, such as a Tikkie. */
  payUrl: string;
  ways: PresentedPaymentMethod[];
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
  ways: PaymentMethod[];
  /** What their bills can be in: the usual one first. */
  currencies: string[];
  photos: boolean;
  /** To ask for notifications with; empty when this Bon does not send them. */
  pushKey: string | null;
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
  | 'sum'
  | 'nothing'
  | 'bad'
  | 'busy'
  | 'photo'
  | 'rate'
  | 'server';

const id = z.string().min(1).max(64);
const cents = z.number().int().min(-10_000_000).max(10_000_000);
export const payUrlInput = z.union([z.literal(''), z.string().trim().max(500).refine(isLink)]);
const wayInput = z
  .object({
    kind: z.enum(['link', 'iban', 'payid', 'text']),
    value: z.string().max(500),
    name: z.string().trim().max(140),
  })
  .transform((way) => ({ ...way, value: formats[way.kind].tidy(way.value) }))
  .refine(({ kind, value, name }) => {
    const { isValid, named } = formats[kind];
    return isValid(value) && (!named || name);
  });
export const waysInput = z.object({ ways: z.array(wayInput).max(20) });
export const bonInput = z.object({
  title: z.string().trim().min(1).max(60),
  totalCents: cents,
  currency: z.string().refine(isCurrency).optional(),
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
/** Bon only sends to the push services of browsers, never to an address someone makes up. */
const PUSH_SERVICES =
  /^https:\/\/([\w-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
const endpoint = z.string().max(1000).regex(PUSH_SERVICES);
export const pushInput = z.object({
  endpoint,
  keys: z.object({ p256dh: z.base64url().max(200), auth: z.base64url().max(100) }),
  language: z.enum(['en', 'nl']),
});
export type PushInput = z.infer<typeof pushInput>;
export const pushOffInput = z.object({ endpoint });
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
