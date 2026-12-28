import { expect, it } from 'vitest';
import { currencySymbol, formatMoney, parseMoney } from './money';
import { randomFrom } from './test-random';

it('distinguishes US and Australian dollars on either installation', () => {
  for (const home of ['USD', 'AUD', 'EUR'])
    expect(currencySymbol('USD', home)).not.toBe(currencySymbol('AUD', home));
});
it('writes amounts as people do where they live', () => {
  const plain = (s: string) => s.replace(/\s/g, ' ').replace('’', "'");
  expect(plain(formatMoney(123456, 'nl-NL'))).toBe('1.234,56');
  expect(plain(formatMoney(123456, 'en-NL'))).toBe('1.234,56');
  expect(plain(formatMoney(123456, 'en-GB'))).toBe('1,234.56');
  expect(plain(formatMoney(123456, 'de-CH'))).toBe("1'234.56");
  expect(plain(formatMoney(123456, 'fr-FR'))).toBe('1 234,56');
});
it('reads back every amount it writes, wherever that is', () => {
  const rnd = randomFrom(3);
  const places =
    'nl-NL en-NL en-US en-IN de-DE de-AT de-CH fr-FR fr-CH sv-SE pl-PL pt-PT es-ES it-IT ar-EG hi-IN';
  for (const place of places.split(' '))
    for (let i = 0; i < 200; i++) {
      const cents = rnd(3_000_000) - 500_000;
      expect(parseMoney(formatMoney(cents, place)), `${cents} in ${place}`).toBe(cents);
    }
});
