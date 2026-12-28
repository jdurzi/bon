import { formatMoney } from '../shared/money';

const page = document.documentElement.dataset;
/** How this visitor's own device writes numbers, unless the owner chose one way for everyone. */
const locale = page.numbers || navigator.language;

export const formatCents = (cents: number) => formatMoney(cents, locale);

const usesComma = formatMoney(0, locale).includes(',');
/** To paste into a bank app: no thousands, and a comma where the app expects one. */
export const pasteCents = (cents: number, comma = usesComma) =>
  comma ? (cents / 100).toFixed(2).replace('.', ',') : (cents / 100).toFixed(2);

/** The codes bills can be in, such as EUR. The first is for new ones. */
export const currencies = (page.currencies ?? 'EUR').split(' ');
export const several = currencies.length > 1;

/** "$" is clear enough on its own; next to other currencies it says whose dollar: "A$". */
export const symbolOf = (currency: string) =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: several ? 'symbol' : 'narrowSymbol',
  })
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value ?? currency;
export const money = (cents: number, currency: string) =>
  `${symbolOf(currency)} ${formatCents(cents)}`;
