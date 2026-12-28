import { electronicFormatIBAN, friendlyFormatIBAN, isValidIBAN } from 'ibantools';

export const tidyIban = (s: string) => electronicFormatIBAN(s.replaceAll('.', '')) ?? '';
/** Knows the format of every country, and the check digits that catch typing mistakes. */
export const isIban = (s: string) => isValidIBAN(tidyIban(s));
/** NL91 ABNA 0417 1643 00 */
export const showIban = (s: string) => friendlyFormatIBAN(s) ?? '';
