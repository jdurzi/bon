import { expect, it } from 'vitest';
import { isIban, showIban, tidyIban } from './iban';

it('accepts real account numbers and catches typing mistakes', () => {
  for (const iban of ['NL91 ABNA 0417 1643 00', 'be68539007547034', 'DE89 3704 0044 0532 0130 00'])
    expect(isIban(iban)).toBe(true);
  for (const iban of [
    'NL91 ABNA 0417 1643 01',
    'NL19 ABNA 0417 1643 00',
    'NL91ABNA041716430',
    '',
    'hello',
  ])
    expect(isIban(iban)).toBe(false);
});
it('shows it in groups of four', () => {
  expect(tidyIban('nl91 abna.0417-1643 00')).toBe('NL91ABNA0417164300');
  expect(showIban('NL91ABNA0417164300')).toBe('NL91 ABNA 0417 1643 00');
});
