import { formatMoney } from '../shared/money';

const page = document.documentElement.dataset;
/** How this visitor's own device writes numbers, unless the owner chose one way for everyone. */
const locale = page.numbers || navigator.language;

export const formatCents = (cents: number) => formatMoney(cents, locale);

const usesComma = formatMoney(0, locale).includes(',');
/** To paste into a bank app: no thousands, and a comma where the app expects one. */
export const pasteCents = (cents: number, comma = usesComma) =>
  comma ? (cents / 100).toFixed(2).replace('.', ',') : (cents / 100).toFixed(2);

/** The code, such as EUR. */
export const currency = page.currency ?? 'EUR';
export const symbol =
  new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value ?? currency;
export const money = (cents: number) => `${symbol} ${formatCents(cents)}`;
