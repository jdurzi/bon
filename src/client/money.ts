import { currentLang } from './i18n';

/** 123456 -> "1,234.56" in English and "1.234,56" in Dutch, as people there type it into a bank app. */
export const formatCents = (cents: number) =>
  (cents / 100).toLocaleString(currentLang() === 'nl' ? 'nl-NL' : 'en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const currency = document.documentElement.dataset.currency ?? '€';
export const money = (cents: number) => `${currency} ${formatCents(cents)}`;
