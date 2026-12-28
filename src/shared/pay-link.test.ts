import { describe, expect, it } from 'vitest';
import { isBunq, payLink, tidyLink } from './pay-link';

describe('payment links', () => {
  it('fills in the exact amount and description on a bunq link', () => {
    expect(payLink('https://bunq.me/naam', 24905, "Café 't Hoekje & Zn: Anna en Bram")).toBe(
      "https://bunq.me/naam?amount=249.05&description=Caf%C3%A9%20't%20Hoekje%20%26%20Zn%3A%20Anna%20en%20Bram",
    );
    expect(payLink('https://bunq.me/naam', 5, 'x')).toContain('amount=0.05&');
  });
  it('replaces an amount that was already in the link', () =>
    expect(payLink('https://www.bunq.me/naam/?amount=100', 1250, 'Test')).toBe(
      'https://bunq.me/naam?amount=12.50&description=Test',
    ));
  it('leaves every other link alone', () => {
    for (const url of [
      'https://tikkie.me/pay/abc?x=1',
      'https://bunq.me/t/abc',
      'https://bunq.me.evil.example/naam',
      'https://bunq.me/',
      'http://bunq.me/naam',
    ]) {
      expect(isBunq(url)).toBe(false);
      expect(payLink(url, 100, 'x')).toBe(url);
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
});
