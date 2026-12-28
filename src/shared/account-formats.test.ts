import { expect, it } from 'vitest';
import { formats } from './account-formats';

const { iban, payid } = formats;
const accepts = (format: typeof iban, text: string) => format.isValid(format.tidy(text));

it('accepts real IBANs and catches typing mistakes', () => {
  for (const s of ['NL91 ABNA 0417 1643 00', 'be68539007547034', 'DE89 3704 0044 0532 0130 00'])
    expect(accepts(iban, s), s).toBe(true);
  for (const s of [
    'NL91 ABNA 0417 1643 01',
    'NL19 ABNA 0417 1643 00',
    'NL91ABNA041716430',
    'hello',
  ])
    expect(accepts(iban, s), s).toBe(false);
});
it('shows an IBAN in groups of four, and copies it without spaces', () => {
  expect(iban.tidy('nl91 abna.0417-1643 00')).toBe('NL91ABNA0417164300');
  expect(iban.present('NL91ABNA0417164300')).toEqual({
    shown: 'NL91 ABNA 0417 1643 00',
    value: 'NL91ABNA0417164300',
    comma: true,
  });
  expect(iban.present('BE68539007547034').comma).toBeUndefined();
});

it('stores every way to write an Australian mobile number the same', () => {
  for (const s of ['0412 345 678', '+61 412 345 678', '61412345678', '(04) 1234-5678'])
    expect(payid.tidy(s), s).toBe('+61412345678');
  expect(payid.present('+61412345678')).toEqual({
    shown: '0412 345 678',
    value: '0412345678',
    comma: false,
  });
});
it('accepts mobile numbers and email addresses as a PayID', () => {
  for (const s of ['0412 345 678', '+31 6 12345678', ' Anna.B+bon@Example.com.au '])
    expect(accepts(payid, s), s).toBe(true);
  for (const s of ['0412 345 67', '02 9374 4000', '0612345678', 'anna@', 'a b@example.com', 'anna'])
    expect(accepts(payid, s), s).toBe(false);
  expect(payid.tidy(' Anna.B@Example.com ')).toBe('anna.b@example.com');
  expect(payid.present('+31612345678')).toMatchObject({
    shown: '+31 6 12345678',
    value: '+31612345678',
  });
});
