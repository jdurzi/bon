/** Accepts "1234.56", "1.234,56", "-12,5", "€ 1 200" and returns cents, or null. */
export function parseMoney(input: string): number | null {
  let s = input
    .replace(/[\s\p{Sc}\p{Cf}'’]/gu, '')
    .replace(/^\p{L}+|\p{L}+$/gu, '')
    .replace('−', '-');
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);
  if (!s) return null;
  if (s.includes(',') && s.includes('.'))
    s =
      s.lastIndexOf(',') > s.lastIndexOf('.')
        ? s.replace(/\./g, '').replace(',', '.')
        : s.replace(/,/g, '');
  else if (s.includes(','))
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return negative && cents ? -cents : cents;
}

/** 123456 as people in this region write it: 1.234,56 or 1,234.56 or 1’234.56. */
export const formatMoney = (cents: number, locale: string) =>
  new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    numberingSystem: 'latn',
  }).format(cents / 100);

/** All amounts are in hundredths, so currencies without them, such as yen, do not fit. */
export function isCurrency(code: string): boolean {
  if (!Intl.supportedValuesOf('currency').includes(code)) return false;
  const format = new Intl.NumberFormat('en', { style: 'currency', currency: code });
  return format.resolvedOptions().maximumFractionDigits === 2;
}

/** "$" is clear enough at home; for another currency it says whose dollar: "A$". */
export const currencySymbol = (currency: string, home: string | undefined) =>
  currency !== home && currency === 'USD'
    ? 'US$'
    : (new Intl.NumberFormat('en', {
        style: 'currency',
        currency,
        currencyDisplay: currency === home ? 'narrowSymbol' : 'symbol',
      })
        .formatToParts(0)
        .find((part) => part.type === 'currency')?.value ?? currency);
