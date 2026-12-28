import { isLink, isPersonal, serviceOf } from './pay-link';

export type PaymentMethodKind = 'link' | 'iban' | 'payid' | 'text';
/** One way an owner can be paid. Text is anything Bon does not know: guests see it as it was typed. */
export type PaymentMethod = { kind: PaymentMethodKind; value: string; name: string };

/** A way as a guest sees it. The value is what their bank app takes. */
export type PresentedPaymentMethod = PaymentMethod & {
  label: string;
  shown: string;
  /** Whether that bank app wants a comma in the amount; undefined when that depends on the guest. */
  comma?: boolean;
};

const EURO_IBAN =
  /^(AD|AT|BE|BG|CY|DE|EE|ES|FI|FR|GR|HR|IE|IT|LT|LU|LV|MC|ME|MT|NL|PT|SI|SK|SM|VA|XK)/;

/** The only currency it pays in, or undefined when that is up to the bill. */
export function currencyOf({ kind, value }: PaymentMethod): string | undefined {
  if (kind === 'link') return serviceOf(value)?.only;
  if (kind === 'payid') return 'AUD';
  return kind === 'iban' && EURO_IBAN.test(value) ? 'EUR' : undefined;
}
export const supportsCurrency = (way: PaymentMethod, currency: string) =>
  (way.kind !== 'link' || isLink(way.value)) && (currencyOf(way) ?? currency) === currency;

/** A Tikkie and the like ask for one payment, so they belong to one bill. */
export const isSingleUseLink = ({ kind, value }: PaymentMethod) =>
  kind === 'link' && !!serviceOf(value) && !isPersonal(value);
