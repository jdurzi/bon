/** A personal bunq.me link (bunq.me/name) opens with the amount and description filled in. */
export function isBunq(payUrl: string): boolean {
  if (!URL.canParse(payUrl)) return false;
  const u = new URL(payUrl);
  return (
    u.protocol === 'https:' &&
    /^(www\.)?bunq\.me$/.test(u.hostname) &&
    /^\/[^/]+\/?$/.test(u.pathname)
  );
}

/** The link to open for this amount; links from other banks stay exactly as they are. */
export function payLink(payUrl: string, cents: number, description: string): string {
  if (!isBunq(payUrl)) return payUrl;
  const u = new URL(payUrl);
  const text = description.replace(/\s+/g, ' ').trim().slice(0, 100);
  // Written by hand: URLSearchParams turns spaces into plus signs.
  return `https://bunq.me${u.pathname.replace(/\/$/, '')}?amount=${(cents / 100).toFixed(2)}&description=${encodeURIComponent(text)}`;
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
