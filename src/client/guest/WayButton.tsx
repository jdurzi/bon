import { Check, Copy, ExternalLink } from 'lucide-react';
import { fillsIn, payLink, paymentText, serviceOf } from '../../shared/pay-link';
import type { PresentedPaymentMethod } from '../../shared/ways';
import { useCopied } from '../copy';
import { useCopy } from '../i18n';
import { money } from '../money';

/** One way to pay: a link to follow, or something to copy into a bank app. */
export function WayButton(props: {
  way: PresentedPaymentMethod;
  cents: number;
  currency: string;
  /** What the payment is for, on links that take it along. */
  text: string;
  main: boolean;
  onOpen: (filled: boolean) => void;
  onCopy: () => void;
}) {
  const { way, cents, currency } = props;
  const { t } = useCopy();
  const [copied, copy] = useCopied();
  const look = props.main ? 'primary wide' : 'outline wide';
  if (way.kind === 'link') {
    const filled = fillsIn(way.value, currency);
    const name = serviceOf(way.value)?.name;
    return (
      <a
        className={`${look} link`}
        href={payLink(way.value, cents, paymentText(props.text), currency)}
        target="_blank"
        rel="noreferrer noopener"
        onClick={() => props.onOpen(filled)}
      >
        {filled && name ? t.payWith(name) : t.copyAndOpen(name)}
        <ExternalLink size={18} aria-hidden />
      </a>
    );
  }
  const what = way.kind === 'text' ? '' : way.label;
  const Icon = copied ? Check : Copy;
  return (
    <div className="account">
      <b>{way.shown}</b>
      <button
        type="button"
        className={look}
        onClick={async () => {
          if (await copy(way.value)) props.onCopy();
        }}
      >
        {copied ? t.copiedWay(what) : t.copyWay(what)}
        <Icon size={18} aria-hidden />
      </button>
      <p role="status">{copied && t.nowPay(money(cents, currency))}</p>
      {way.name && (
        <p>
          {t.checkName} <b>{way.name}</b>
        </p>
      )}
    </div>
  );
}
