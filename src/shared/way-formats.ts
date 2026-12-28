import { electronicFormatIBAN, friendlyFormatIBAN, isValidIBAN } from 'ibantools';
import { type PhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
import { regexes } from 'zod/v4/core';
import { isLink, parseLink, serviceOf, tidyLink } from './pay-link';
import type { PaymentMethod, PaymentMethodKind, PresentedPaymentMethod } from './ways';

type Format = {
  /** The one way it is stored, however it was typed. */
  tidy: (text: string) => string;
  isValid: (value: string) => boolean;
  /** Banks compare or show the name, so it does not go without one. */
  named?: true;
  present: (
    value: string,
  ) => Omit<PresentedPaymentMethod, keyof PaymentMethod> & { value?: string };
};

const link: Format = {
  tidy: tidyLink,
  isValid: isLink,
  present: (value) => {
    const service = serviceOf(value);
    const parsed = parseLink(value);
    // Keep an invalid legacy entry visible to its owner so they can remove it.
    if (!parsed) return { label: value, shown: '' };
    const { host, pathname } = parsed;
    const site = host.replace(/^www\./, '');
    return { label: service?.name ?? site, shown: site + pathname, comma: service?.comma };
  },
};

const iban: Format = {
  tidy: (text) => electronicFormatIBAN(text.replaceAll('.', '')) ?? '',
  isValid: isValidIBAN,
  named: true,
  present: (value) => ({
    label: 'IBAN',
    shown: friendlyFormatIBAN(value) ?? value,
    comma: value.startsWith('NL') || undefined,
  }),
};

const mobile = (text: string) =>
  parsePhoneNumberFromString(text.trim(), { defaultCountry: 'AU', extract: false });
const showMobile = (number: PhoneNumber) =>
  number.country === 'AU' ? number.formatNational() : number.formatInternational();

/** An Australian mobile number or email address. Only the banks know which ones exist. */
const payid: Format = {
  tidy: (text) =>
    text.includes('@') ? text.trim().toLowerCase() : (mobile(text)?.number ?? text.trim()),
  isValid: (value) =>
    value.includes('@') ? regexes.email.test(value) : !!mobile(value)?.isValid(),
  named: true,
  present: (value) => {
    const number = value.includes('@') ? undefined : mobile(value);
    const shown = number ? showMobile(number) : value;
    return { label: 'PayID', shown, value: shown.replaceAll(' ', ''), comma: false };
  },
};

const text: Format = {
  tidy: (s) => s.trim().replace(/\s+/g, ' '),
  isValid: (value) => value.length > 0 && value.length <= 140,
  present: (value) => ({ label: value, shown: value }),
};

export const formats: Record<PaymentMethodKind, Format> = { link, iban, payid, text };

export const present = (way: PaymentMethod): PresentedPaymentMethod => ({
  ...way,
  ...formats[way.kind].present(way.value),
});

/** The start of something Bon does know, so it waits for the rest. */
const UNFINISHED = /^([a-z]{2}\d{2}[\sa-z\d]*|[\d\s()+.-]{1,16}|(https?:\/*)?[\w.-]*)$/i;

/** What someone means with what they typed or pasted, or null when that is not clear yet. */
export function recognise(typed: string, currency: string): Omit<PaymentMethod, 'name'> | null {
  const as = (kind: PaymentMethodKind) => {
    const value = formats[kind].tidy(typed);
    return formats[kind].isValid(value) ? { kind, value } : null;
  };
  // Elsewhere an email address or a foreign number is more likely to be something else.
  const isPayId = currency === 'AUD' || mobile(typed)?.country === 'AU';
  if (/^https?:/i.test(typed.trim())) return as('link');
  if (/^(cash|contant)$/i.test(typed.trim())) return as('text');
  return (
    as('link') ??
    as('iban') ??
    (isPayId ? as('payid') : null) ??
    (UNFINISHED.test(typed.trim()) ? null : as('text'))
  );
}
