// Turns text from a receipt (OCR boxes, or pasted text) into lines with a quantity and price.

export type Word = { text: string; x: number; y: number; w: number; h: number };
type ParsedLine = { name: string; qty: number; cents: number; table: boolean };
export type Parsed = { title: string; lines: ParsedLine[]; totalCents: number | null };

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

/** Drops dividers read as Chinese strokes, and digits of several rows stacked into one tall box. */
const usable = (words: Word[]) =>
  words
    .filter(
      (w) =>
        /[\p{L}\p{N}]/u.test(w.text) &&
        !/\p{Script=Han}/u.test(w.text) &&
        !(w.text.trim().length > 1 && w.h > w.w * 1.4),
    )
    .map((w) => ({ ...w, cx: w.x + w.w / 2, cy: w.y + w.h / 2 }));
const PRICE_BOX = /^\D{0,5}\d+[.,]\s?\d{2}\D{0,3}$/;

/** How far rows drop per pixel to the right, because the photo is tilted. */
export function tilt(input: Word[]): number {
  const words = usable(input);
  const height = median(words.map((w) => w.h));
  // The right tilt is the one where prices line up best with the text to their left.
  const prices = words.filter((w) => PRICE_BOX.test(w.text));
  let slope = 0;
  let best = Infinity;
  for (let i = 0; i <= 80; i++) {
    const s = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.004; // smallest tilt first
    const cost = prices.reduce((sum, p) => {
      const gaps = words
        .filter((w) => w.cx < p.cx - p.w)
        .map((w) => Math.abs(w.cy - s * w.cx - (p.cy - s * p.cx)));
      return sum + Math.min(height, ...gaps);
    }, 0);
    if (cost < best - 0.01 * height) [best, slope] = [cost, s];
  }
  return slope;
}

/** Joins OCR boxes that sit on the same printed line. */
function wordsToRows(input: Word[]): string[] {
  const words = usable(input);
  if (!words.length) return [];
  const slope = tilt(input);
  const flat = words.map((w) => ({ ...w, fy: w.cy - slope * w.cx })).sort((a, b) => a.fy - b.fy);
  // Boxes are drawn wider than the text, so on a tight receipt the distance between prices says more than box height.
  const prices = flat.filter((w) => PRICE_BOX.test(w.text));
  const right = Math.max(...prices.map((w) => w.x + w.w));
  const column = prices.filter((w) => right - w.x - w.w < w.h);
  const height = median(words.map((w) => w.h));
  const pitch = median(column.slice(1).map((w, i) => w.fy - column[i]!.fy)) || height;
  const reach = Math.min(height, pitch) * 0.5;
  const rows: (typeof flat)[] = [];
  for (const w of flat) {
    const row = rows.at(-1);
    const y = row && row.reduce((n, r) => n + r.fy, 0) / row.length;
    if (row && Math.abs(w.fy - y!) < reach) row.push(w);
    else rows.push([w]);
  }
  return rows.map((r) =>
    r
      .sort((a, b) => a.x - b.x)
      .map((w) => w.text.trim())
      .join('  '),
  );
}

const PRICE =
  /(?:€|EUR|A?\$|AUD)?\s*(-?)\s*(?:€|EUR|A?\$|AUD)?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)\s?[,.]\s?(\d{2})\s?(-?)\s*(?:€|EUR|AUD)?(?:\s+[A-Da-d])?\s*$/i;
const TOTAL =
  /^(?!sub)(?:.*\b)?(totaal|total|te betalen|te voldoen|(?:amount|balance) (?:due|payable))\b/i;
const SKIP =
  /\b(btw|vat|gst|sub-?\s?tota+l|pin|eftpos|maestro|v ?pay|visa|mastercard|amex|contant|wisselgeld|cash|bankpas|ideal|betaald|kaart|grondslag|kvk|tel|iban)\b|^\s*(incl|excl|netto|bruto|over)\b|^\s*\d+([.,]\d+)?\s?%/i;
const TIP = /\b(fooi|tip|gratuity)\b/i;
const DISCOUNT = /\b(korting|discount)\b/i;
const FOR_TABLE =
  /\b(fooi|tip|gratuity|service|servicekosten|korting|discount|couvert|toeslag|surcharge)\b/i;
const WEIGHT = /^\d+[.,]\d+\s?kg\b/i;
const GENERIC = /^(grand |eet)?(restaurant|caf[eé]|brasserie|bistro|bar)$/i;
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

function takePrice(row: string): { label: string; cents: number } | null {
  const m = PRICE.exec(row);
  if (!m) return null;
  const cents = Number(m[2]!.replace(/[., ]/g, '')) * 100 + Number(m[3]);
  return { label: row.slice(0, m.index).trim(), cents: m[1] || m[4] ? -cents : cents };
}

/** More than this is a number on the menu, not a quantity. The API has the same limits. */
const MAX_QTY = 50;
const MAX_NAME = 80;

function takeQty(label: string): { qty: number; name: string } {
  const s = label
    .replace(/^(\d+)\s+\1\s+(?=\p{L})/u, '$1 ')
    .replace(/^(\d*)\s*(\p{Lu})\s+(?=\2\p{Ll})/u, '$1 ')
    .trim(); // OCR sometimes reads a lone digit or first letter twice
  const m = /^(\d{1,2})\s*(?:[x×*]\s*|\s+)(.*)$/i.exec(s) ?? /^(\d{1,2})\s*[x×]?$/i.exec(s);
  const qty = m ? Number(m[1]) : 1;
  return qty >= 1 && qty <= MAX_QTY && m ? { qty, name: (m[2] ?? '').trim() } : { qty: 1, name: s };
}

const clean = (s: string) =>
  s
    .replace(/(?<=\p{L})1(?=\p{L})/gu, 'l')
    .replace(/\s+/g, ' ')
    .replace(/[\s.…:_@-]+$/, '')
    .replace(/^[\s.:_^#-]+/, '')
    .trim();

function parseRows(input: string[]): Parsed {
  let rows = input.map((r) => r.trim().replace(/\s{3,}/g, '  ')).filter(Boolean);

  // Text copied from a photo can list all names first and all prices after.
  const names = rows.filter((r) => /^\d{1,2}\s*x?\s+\p{L}/iu.test(r) && !takePrice(r));
  const bare = rows.filter((r) => takePrice(r)?.label === '');
  if (
    names.length > 1 &&
    bare.length >= names.length &&
    !rows.some((r) => letters(takePrice(r)?.label ?? '') > 1 && !SKIP.test(r) && !TOTAL.test(r))
  ) {
    const rest = rows.filter((r) => !names.includes(r) && !takePrice(r));
    const sum =
      bare.length > names.length
        ? Math.max(...bare.slice(names.length).map((r) => takePrice(r)!.cents))
        : null;
    rows = [
      ...rest.filter((r) => !TOTAL.test(r) && !SKIP.test(r)),
      ...names.map((n, i) => `${n}  ${bare[i]}`),
      ...(sum ? [`Totaal ${(sum / 100).toFixed(2)}`] : []),
    ];
  }

  const lines: ParsedLine[] = [];
  let title = '';
  let total: number | null = null;
  let tipAfterTotal = 0;
  let waiting = ''; // a row without a price: a name whose price follows, or the rest of a long name
  const finishName = () => {
    const last = lines.at(-1);
    if (last && waiting && takeQty(waiting).name === waiting)
      last.name = clean(`${last.name} ${waiting}`).slice(0, MAX_NAME);
    waiting = '';
  };
  for (const row of rows) {
    const priced = takePrice(row);
    if (!priced) {
      if (
        !lines.length &&
        letters(row) >= 4 &&
        (!title ||
          (GENERIC.test(title) &&
            clean(row).length > title.length &&
            row.toLowerCase().startsWith(title.toLowerCase()) &&
            !/\d/.test(row)))
      )
        title = clean(row);
      if (total !== null) continue;
      waiting = letters(row) >= 3 && !SKIP.test(row) && !TOTAL.test(row) ? row : '';
      continue;
    }
    if (SKIP.test(row)) continue;
    if (TOTAL.test(priced.label)) {
      finishName();
      if (total === null || priced.cents > total) [total, tipAfterTotal] = [priced.cents, 0];
      continue;
    }
    if (total !== null && !TIP.test(priced.label)) continue;
    let label = priced.label;
    const unit = takePrice(label); // "3 Bier 4,50 13,50"
    if (unit) label = unit.label.replace(/[\s@x×à]+$/i, (tail) => (/\s/.test(tail) ? '' : tail));
    let { qty, name } = takeQty(label);
    if (letters(name) < 2 || (waiting && WEIGHT.test(label))) {
      if (!waiting) continue;
      const before = takeQty(waiting);
      name = before.name;
      if (qty === 1) qty = before.qty;
    } else finishName();
    // Total ÷ price per piece is safer than a lone digit in the margin.
    const pieces = unit && unit.cents > 0 ? priced.cents / unit.cents : 0;
    if (Number.isInteger(pieces) && pieces >= 1 && pieces <= MAX_QTY) {
      qty = pieces;
      name = name.replace(/^\d+\s+(?=\p{L})/u, ''); // digits from other rows in the margin
    }
    waiting = '';
    const cents = DISCOUNT.test(name) ? -Math.abs(priced.cents) : priced.cents;
    if (!cents) continue; // free extras and notes
    if (total !== null) tipAfterTotal += cents;
    lines.push({ name: clean(name).slice(0, MAX_NAME), qty, cents, table: FOR_TABLE.test(name) });
  }
  if (total !== null) total += tipAfterTotal;

  // Some tills print the price per piece only; accept that reading when it is the one that adds up.
  const sum = (ls: ParsedLine[]) => ls.reduce((n, l) => n + l.cents, 0);
  if (total !== null && sum(lines) !== total) {
    const each = lines.map((l) => ({ ...l, cents: l.cents * l.qty }));
    if (sum(each) === total) return { title, lines: each, totalCents: total };
  }
  return { title, lines, totalCents: total };
}

export const parseText = (text: string) =>
  parseRows(text.split(/\r?\n/).map((r) => r.replace(/\t/g, '  ')));
export const parseWords = (words: Word[]) => parseRows(wordsToRows(words));

/** Whether the lines come to the total: then it has been read right. */
export const addsUp = (p: Parsed) =>
  p.totalCents !== null && p.lines.reduce((n, l) => n + l.cents, 0) === p.totalCents;

/** The best of several readings of one photo: one that adds up, otherwise the one with most lines. */
export function parseBest(readings: Word[][]): Parsed {
  const all = readings.map(parseWords);
  return (
    all.find(addsUp) ??
    all.sort((a, b) => b.lines.length - a.lines.length)[0] ?? {
      title: '',
      lines: [],
      totalCents: null,
    }
  );
}
