import type { BonInput, BonView, Me } from '../../shared/api';
import { parseMoney } from '../../shared/money';
import type { Parsed } from '../../shared/parse-receipt';
import { formatCents } from '../money';
import { storage } from '../storage';
import { INKS } from '../ui';

/** A receipt line as typed: quantity and price stay text until the bon is saved. */
export type DraftLine = { id: string; name: string; qty: string; price: string; table: boolean };
type DraftPerson = BonInput['people'][number];
export type Draft = {
  title: string;
  total: string;
  currency: string;
  lines: DraftLine[];
  people: DraftPerson[];
  payUrl: string;
  /** One plain amount for everyone, without lines. */
  simple: boolean;
  /** Typed by hand: until someone fills in a total, it is simply what the lines come to. */
  typed?: boolean;
};

export const newLine = (): DraftLine => ({
  id: crypto.randomUUID(),
  name: '',
  qty: '1',
  price: '',
  table: false,
});
export const isQty = (n: number) => Number.isInteger(n) && n >= 1 && n <= 50;
export const isBlank = (l: DraftLine) => !l.name.trim() && !l.price.trim();

/** The first colour nobody has yet. */
export function freeColor(people: { color: number }[]) {
  const color = INKS.findIndex((_, i) => !people.some((p) => p.color === i));
  return color < 0 ? people.length % INKS.length : color;
}
export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The lines and people of a saved bon, ready to edit. */
export const fromBon = (bon: BonView): Pick<Draft, 'lines' | 'people'> => ({
  lines: bon.lines.map((l) => ({
    id: l.id,
    name: l.name,
    qty: String(l.qty),
    price: formatCents(l.cents),
    table: l.table,
  })),
  people: bon.people.map(({ id, name, color, owner }) => ({ id, name, color, owner })),
});

export function startDraft(me: Me, bon?: BonView): Draft {
  if (!bon)
    return {
      title: '',
      total: '',
      currency: me.currencies[0]!,
      lines: [],
      people: [{ id: crypto.randomUUID(), name: me.name, color: 0, owner: true }],
      payUrl: '',
      simple: false,
    };
  const [first] = bon.lines;
  return {
    ...fromBon(bon),
    title: bon.title,
    total: formatCents(bon.totalCents),
    currency: bon.currency,
    payUrl: bon.payUrl,
    simple: bon.lines.length === 1 && !!first?.table && first.name === bon.title,
  };
}

/** Tills print in capitals; "CARPACCIO" reads better as "Carpaccio". */
const uncapitalize = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : s;

/** Adds what was read from a photo or pasted text. */
export function addReading(draft: Draft, read: Parsed): Draft {
  const lines = [
    ...draft.lines.filter((l) => !isBlank(l)),
    ...read.lines.map((l) => ({
      id: crypto.randomUUID(),
      name: uncapitalize(l.name),
      qty: String(l.qty),
      price: formatCents(l.cents),
      table: l.table,
    })),
  ];
  return {
    ...draft,
    lines: lines.length ? lines : [newLine()],
    total: read.totalCents === null ? draft.total : formatCents(read.totalCents),
    title: draft.title || uncapitalize(read.title).slice(0, 60),
  };
}

/** The draft as numbers, and whether it is complete. */
export function check(draft: Draft) {
  const used = draft.simple
    ? [
        {
          id: draft.lines[0]?.id ?? 'amount',
          name: draft.title,
          qty: '1',
          price: draft.total,
          table: true,
        },
      ]
    : draft.lines.filter((l) => !isBlank(l));
  const lines = used.map((l) => ({
    id: l.id,
    name: l.name.trim(),
    qty: Number(l.qty),
    cents: parseMoney(l.price),
    table: l.table,
  }));
  const sum = lines.reduce((n, l) => n + (l.cents ?? 0), 0);
  const totalCents = draft.typed && !draft.total.trim() ? sum : parseMoney(draft.total);
  const linesOk =
    lines.length > 0 && lines.every((l) => l.name && l.cents !== null && isQty(l.qty));
  /** Positive when the lines come to less than the total. */
  const missing = (totalCents ?? 0) - sum;
  return {
    badQty: lines.some((l) => !isQty(l.qty)),
    lines: lines.map((l) => ({ ...l, cents: l.cents ?? 0 })),
    totalCents,
    sum,
    missing,
    linesOk,
    adds: linesOk && totalCents !== null && !missing && (!draft.simple || totalCents > 0),
  };
}
export type Checked = ReturnType<typeof check>;

const isText = (...values: unknown[]) => values.every((v) => typeof v === 'string');
/** A draft from an older version, or a damaged one, is dropped instead of breaking the page. */
function isDraft(d: Partial<Draft> | null): d is Draft {
  return (
    !!d &&
    isText(d.title, d.total, d.payUrl) &&
    Array.isArray(d.lines) &&
    d.lines.every((l) => l && isText(l.id, l.name, l.qty, l.price)) &&
    Array.isArray(d.people) &&
    d.people.every((p) => p && isText(p.id, p.name) && typeof p.color === 'number')
  );
}

/** Unfinished work stays on this device until it is shared, so closing the page loses nothing. */
export function draftsFor(scope: string) {
  const key = (id?: string) => `draft:${scope}:${id ?? 'new'}`;
  return {
    get(id?: string): Draft | null {
      try {
        const draft = JSON.parse(storage.get(key(id)) ?? 'null');
        return isDraft(draft) ? draft : null;
      } catch {
        return null;
      }
    },
    set: (id: string | undefined, draft: Draft) => storage.set(key(id), JSON.stringify(draft)),
    drop: (id?: string) => storage.drop(key(id)),
  };
}

/** The next new bill, or the one that was being made, in this currency. */
export function startIn(me: Me, currency: string) {
  const drafts = draftsFor(me.draftScope);
  drafts.set(undefined, { ...startDraft(me), ...drafts.get(), currency });
}
