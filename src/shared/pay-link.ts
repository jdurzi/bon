type Service = {
  name: string;
  host: RegExp;
  /** People there type a comma, whatever language they read Bon in. */
  comma?: boolean;
  /** Only pays in this currency; without it, in any. */
  only?: string;
  /** Makes a personal link open with everything filled in. */
  fill?: (link: string, cents: number, text: string, currency: string) => string;
};

const services: Service[] = [
  {
    name: 'bunq',
    host: /^(www\.)?bunq\.me$/,
    only: 'EUR',
    fill: (link, cents, text) =>
      `${link}?amount=${(cents / 100).toFixed(2)}&description=${encodeURIComponent(text)}`,
  },
  {
    // Not described by Revolut, but it is what their own page reads.
    name: 'Revolut',
    host: /^(www\.)?revolut\.me$/,
    fill: (link, cents, text, currency) =>
      `${link}?currency=${currency}&amount=${cents}&note=${encodeURIComponent(text.slice(0, 64).toWellFormed())}`,
  },
  { name: 'Tikkie', host: /^(www\.)?tikkie\.me$/, comma: true, only: 'EUR' },
  { name: 'Rabobank', host: /(^|\.)rabobank\.nl$/, comma: true, only: 'EUR' },
  { name: 'ING', host: /(^|\.)ing\.nl$/, comma: true, only: 'EUR' },
];

const parse = (payUrl: string) => {
  const url = URL.canParse(payUrl) ? new URL(payUrl) : null;
  return url?.protocol === 'https:' ? url : null;
};
/** The payment service behind a link, when Bon knows it. */
export function serviceOf(payUrl: string): Service | undefined {
  const host = parse(payUrl)?.hostname ?? '';
  return services.find((s) => s.host.test(host));
}
/** A link to someone's own page, such as bunq.me/name: it keeps working for every bill. */
export const isPersonal = (payUrl: string) =>
  !!serviceOf(payUrl)?.fill && /^\/[^/]+\/?$/.test(parse(payUrl)?.pathname ?? '');

/** Whether this link can be used for a bill in this currency. Links Bon does not know may well be. */
export const suits = (payUrl: string, currency: string) =>
  (serviceOf(payUrl)?.only ?? currency) === currency;

/** Whether the amount is already there when the link opens. */
export const fillsIn = (payUrl: string, currency: string) =>
  isPersonal(payUrl) && suits(payUrl, currency);

/** What the payment is for, within what banks accept. */
export const paymentText = (text: string) =>
  text.replace(/\s+/g, ' ').trim().slice(0, 100).toWellFormed();

/** The link to open for this amount; links Bon cannot fill in stay exactly as they are. */
export function payLink(payUrl: string, cents: number, text: string, currency: string): string {
  const url = parse(payUrl);
  const fill = serviceOf(payUrl)?.fill;
  if (!url || !fill || !fillsIn(payUrl, currency)) return payUrl;
  const link = `https://${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/$/, '')}`;
  return fill(link, cents, paymentText(text), currency);
}

/** Good enough to share: a full https address. */
export const isLink = (s: string) => /^https:\/\/\S+\.\S+/.test(s);

/** Takes "bunq.me/name" without https:// in front, or a whole message with a link in it. */
export function tidyLink(text: string): string {
  const s = text.trim();
  const link = /https:\/\/\S+/i.exec(s)?.[0].replace(/[.,;)]+$/, '');
  if (link) return `https://${link.slice(8)}`;
  return /^[\w-]+(\.[\w-]+)+\//.test(s) ? `https://${s}` : s;
}
