export const tidyIban = (s: string) => s.replace(/[\s.-]/g, '').toUpperCase();

/** Checks the length and the two check digits, which catch nearly every typing mistake. */
export function isIban(s: string): boolean {
  const iban = tidyIban(s);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith('NL') && iban.length !== 18) return false;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) =>
    String(c.charCodeAt(0) - 55),
  );
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1;
}

/** NL91 ABNA 0417 1643 00 */
export const showIban = (iban: string) => tidyIban(iban).replace(/(.{4})(?=.)/g, '$1 ');
