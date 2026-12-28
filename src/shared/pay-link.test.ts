import { describe, expect, it } from 'vitest';
import { fillsIn, isPersonal, payLink, serviceOf, suits, tidyLink } from './pay-link';

describe('payment links', () => {
  it('fills in the exact amount and description on a bunq link', () => {
    expect(payLink('https://bunq.me/naam', 24905, "Café 't Hoekje & Zn: Anna en Bram", 'EUR')).toBe(
      "https://bunq.me/naam?amount=249.05&description=Caf%C3%A9%20't%20Hoekje%20%26%20Zn%3A%20Anna%20en%20Bram",
    );
    expect(payLink('https://bunq.me/naam', 5, 'x', 'EUR')).toContain('amount=0.05&');
  });
  it('replaces an amount that was already in the link', () =>
    expect(payLink('https://www.bunq.me/naam/?amount=100', 1250, 'Test', 'EUR')).toBe(
      'https://bunq.me/naam?amount=12.50&description=Test',
    ));
  it('knows which links only pay in euros', () => {
    for (const url of ['https://bunq.me/naam', 'https://tikkie.me/pay/abc'])
      expect([suits(url, 'EUR'), suits(url, 'AUD')], url).toEqual([true, false]);
    for (const url of ['https://revolut.me/naam', 'https://example.com/pay'])
      expect(suits(url, 'AUD'), url).toBe(true);
  });
  it('leaves every other link alone', () => {
    for (const url of [
      'https://tikkie.me/pay/abc?x=1',
      'https://bunq.me/t/abc',
      'https://bunq.me.evil.example/naam',
      'https://bunq.me/',
      'http://bunq.me/naam',
      'https://revolut.me/p/abc',
      'https://revolut.me.evil.example/naam',
    ]) {
      expect(isPersonal(url)).toBe(false);
      expect(payLink(url, 100, 'x', 'EUR')).toBe(url);
    }
  });
  it('adds https when it is missing', () => {
    expect(tidyLink(' bunq.me/naam ')).toBe('https://bunq.me/naam');
    expect(tidyLink('https://bunq.me/naam')).toBe('https://bunq.me/naam');
    expect(tidyLink('javascript:alert(1)')).toBe('javascript:alert(1)');
  });
  it('finds the link in a whole message', () => {
    expect(tidyLink('Betaal hier: HTTPS://tikkie.me/pay/abc.')).toBe('https://tikkie.me/pay/abc');
  });
  it('fills in Revolut in whole cents, with a short note', () => {
    const link = payLink(
      'https://revolut.me/naam',
      7850,
      `Anna en Bram - ${'x'.repeat(80)}`,
      'EUR',
    );
    expect(link).toMatch(
      /^https:\/\/revolut\.me\/naam\?currency=EUR&amount=7850&note=Anna%20en%20Bram/,
    );
    expect(new URL(link).searchParams.get('note')).toHaveLength(64);
  });
  it('fills in bunq only in euros', () => {
    expect(fillsIn('https://bunq.me/naam', 'USD')).toBe(false);
    expect(fillsIn('https://revolut.me/naam', 'USD')).toBe(true);
    expect(fillsIn('https://tikkie.me/pay/abc', 'EUR')).toBe(false);
  });
  it('knows the services people use', () => {
    const name = (url: string) => serviceOf(url)?.name;
    expect(name('https://tikkie.me/pay/abc')).toBe('Tikkie');
    expect(name('https://betaalverzoek.rabobank.nl/betaalverzoek/?id=x')).toBe('Rabobank');
    expect(name('https://nottikkie.me/pay')).toBeUndefined();
  });
  it('survives an emoji where the text is cut off', () => {
    for (let n = 55; n < 105; n++)
      for (const site of ['bunq', 'revolut'])
        expect(() =>
          payLink(`https://${site}.me/naam`, 100, `${'x'.repeat(n)}🍕🍕`, 'EUR'),
        ).not.toThrow();
  });
});
