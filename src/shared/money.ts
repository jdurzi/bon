/** Accepts "1234.56", "1.234,56", "-12,5", "€ 1 200" and returns cents, or null. */
export function parseMoney(input: string): number | null {
  let s = input
    .replace(/[\s\p{Sc}]/gu, '')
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
