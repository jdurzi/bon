import { describe, expect, it } from 'vitest';
import { present, recognise } from './way-formats';
import { currencyOf, isSingleUseLink, type PaymentMethod, supportsCurrency } from './ways';

const kindOf = (typed: string, currency = 'EUR') => recognise(typed, currency)?.kind ?? null;
const way = (typed: string, currency = 'EUR'): PaymentMethod => ({
  name: '',
  ...recognise(typed, currency)!,
});

describe('recognising a way to be paid', () => {
  it('knows links, IBANs and PayIDs however they are written', () => {
    expect(recognise('bunq.me/anna', 'EUR')).toEqual({
      kind: 'link',
      value: 'https://bunq.me/anna',
    });
    expect(recognise('nl91 abna.0417-1643 00', 'EUR')).toEqual({
      kind: 'iban',
      value: 'NL91ABNA0417164300',
    });
    for (const typed of ['0412 345 678', '+61 412 345 678', '61412345678', '(04) 1234-5678'])
      expect(recognise(typed, 'EUR'), typed).toEqual({ kind: 'payid', value: '+61412345678' });
  });
  it('takes an email address or foreign number for a PayID only in Australia', () => {
    for (const typed of [' Anna.B@Example.com ', '+31 6 12345678'])
      expect(kindOf(typed, 'AUD'), typed).toBe('payid');
    expect(kindOf('anna@example.com')).toBe('text');
    expect(kindOf('+31 6 12345678')).toBeNull();
  });
  it('keeps cash and instructions containing a phone number as text', () => {
    for (const text of ['Cash', 'Contant', 'Cash please or call 0412 345 678'])
      expect(recognise(text, 'AUD')).toEqual({ kind: 'text', value: text });
    expect(recognise('https://example.com:abc/pay', 'EUR')).toBeNull();
    expect(
      present({ kind: 'link', value: 'https://example.com:abc/pay', name: '' }).label,
    ).toContain('example.com');
  });
  it('shows anything else as it was typed', () => {
    for (const typed of ['Zelle 555 0100', 'Cash is fine', 'BSB 062-000, account 1234 5678'])
      expect(recognise(typed, 'USD')).toEqual({ kind: 'text', value: typed });
  });
  it('waits for the rest of something it does know', () => {
    for (const typed of [
      '',
      'bunq',
      'bunq.me',
      'https://',
      'NL91 ABNA 0417',
      '0412 345',
      '062-000',
    ])
      expect(kindOf(typed), typed).toBeNull();
    expect(kindOf('NL91 ABNA 0417 1643 01'), 'a typing mistake').toBeNull();
  });
});

it('checks currency compatibility for each payment method', () => {
  expect(currencyOf(way('tikkie.me/pay/abc'))).toBe('EUR');
  expect(currencyOf(way('NL91 ABNA 0417 1643 00'))).toBe('EUR');
  expect(currencyOf(way('GB29 NWBK 6016 1331 9268 19'))).toBeUndefined();
  expect(currencyOf(way('0412 345 678'))).toBe('AUD');
  for (const typed of ['revolut.me/anna', 'example.com/pay', 'Zelle 555 0100'])
    expect(supportsCurrency(way(typed), 'CHF'), typed).toBe(true);
});
it('knows which links are for one bill', () => {
  for (const typed of ['tikkie.me/pay/abc', 'bunq.me/t/abc'])
    expect(isSingleUseLink(way(typed)), typed).toBe(true);
  for (const typed of ['bunq.me/anna', 'example.com/pay', 'NL91 ABNA 0417 1643 00'])
    expect(isSingleUseLink(way(typed)), typed).toBe(false);
});
it('shows a way for people, and copies it for bank apps', () => {
  expect(present(way('NL91ABNA0417164300'))).toMatchObject({
    label: 'IBAN',
    shown: 'NL91 ABNA 0417 1643 00',
    value: 'NL91ABNA0417164300',
    comma: true,
  });
  expect(present(way('+61412345678'))).toMatchObject({
    label: 'PayID',
    shown: '0412 345 678',
    value: '0412345678',
    comma: false,
  });
  expect(present(way('bunq.me/anna'))).toMatchObject({ label: 'bunq', shown: 'bunq.me/anna' });
  expect(present(way('www.example.com/pay'))).toMatchObject({ label: 'example.com' });
});
