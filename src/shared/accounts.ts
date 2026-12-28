export type AccountKind = 'iban' | 'payid';
export type Account = { value: string; name: string };
/** Where an owner can be paid without a link, at most one of each kind. */
export type Accounts = Partial<Record<AccountKind, Account>>;

/** Currencies with their own way to pay a person. Everywhere else that is an IBAN. */
const kinds: Record<string, AccountKind | undefined> = { AUD: 'payid' };
export const kindFor = (currency: string): AccountKind => kinds[currency] ?? 'iban';

/** An account as a guest sees it, and as their bank app takes it. */
export type Transfer = {
  kind: AccountKind;
  name: string;
  shown: string;
  value: string;
  /** Whether that bank app wants a comma in the amount; undefined when that depends on the guest. */
  comma?: boolean;
};
