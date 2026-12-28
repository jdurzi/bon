import { electronicFormatIBAN, friendlyFormatIBAN, isValidIBAN } from 'ibantools';
import { type PhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
import { regexes } from 'zod/v4/core';
import type { AccountKind, Transfer } from './accounts';

type Format = {
  /** The one way it is stored, however it was typed. */
  tidy: (text: string) => string;
  isValid: (value: string) => boolean;
  /** Takes a stored value. */
  present: (value: string) => Pick<Transfer, 'shown' | 'value' | 'comma'>;
};

const iban: Format = {
  tidy: (text) => electronicFormatIBAN(text.replaceAll('.', '')) ?? '',
  isValid: isValidIBAN,
  present: (value) => ({
    shown: friendlyFormatIBAN(value) ?? value,
    value,
    comma: value.startsWith('NL') || undefined,
  }),
};

const mobile = (text: string) => parsePhoneNumberFromString(text, 'AU');
const showMobile = (number: PhoneNumber) =>
  number.country === 'AU' ? number.formatNational() : number.formatInternational();

/** A mobile number or email address. Only the banks know which ones exist. */
const payid: Format = {
  tidy: (text) =>
    text.includes('@') ? text.trim().toLowerCase() : (mobile(text)?.number ?? text.trim()),
  isValid: (value) =>
    value.includes('@') ? regexes.email.test(value) : !!mobile(value)?.isValid(),
  present: (value) => {
    const number = value.includes('@') ? undefined : mobile(value);
    const shown = number ? showMobile(number) : value;
    return { shown, value: shown.replaceAll(' ', ''), comma: false };
  },
};

export const formats: Record<AccountKind, Format> = { iban, payid };
