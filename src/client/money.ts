import { currentLang } from './i18n';

const inStyle = (cents: number, locale: string) =>
  (cents / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 123456 -> "1,234.56" in English and "1.234,56" in Dutch. */
export const formatCents = (cents: number) =>
  inStyle(cents, currentLang() === 'nl' ? 'nl-NL' : 'en-GB');

/** To paste into a bank app: no thousands, and a comma where the app is Dutch. */
export const pasteCents = (cents: number, comma = currentLang() === 'nl') =>
  comma ? (cents / 100).toFixed(2).replace('.', ',') : (cents / 100).toFixed(2);

/** The code, such as EUR. */
export const currency = document.documentElement.dataset.currency ?? 'EUR';
export const symbol =
  new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value ?? currency;
export const money = (cents: number) => `${symbol} ${formatCents(cents)}`;
