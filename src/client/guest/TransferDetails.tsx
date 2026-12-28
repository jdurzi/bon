import { ChevronDown, Copy } from 'lucide-react';
import { useState } from 'react';
import type { Transfer } from '../../shared/api';
import { showIban } from '../../shared/iban';
import { paymentText } from '../../shared/pay-link';
import { useCopy } from '../i18n';
import { money, pasteCents } from '../money';
import { useToast } from '../toasts';
import { copyText } from '../ui';

/** Works from any bank account: everything a transfer needs, each with one tap to copy. */
export function TransferDetails(props: {
  transfer: Transfer;
  cents: number;
  text: string;
  /** With a payment link above it, this stays folded away. */
  folded: boolean;
}) {
  const { t } = useCopy();
  const toast = useToast();
  const [open, setOpen] = useState(!props.folded);
  if (!open)
    return (
      <button type="button" className="plain" aria-expanded={false} onClick={() => setOpen(true)}>
        {t.orTransfer}
        <ChevronDown size={18} aria-hidden />
      </button>
    );
  const text = paymentText(props.text);
  const rows = [
    [
      t.amount,
      money(props.cents),
      pasteCents(props.cents, props.transfer.iban.startsWith('NL') || undefined),
    ],
    [t.iban, showIban(props.transfer.iban), props.transfer.iban],
    [t.accountName, props.transfer.name, props.transfer.name],
    [t.reference, text, text],
  ] as const;
  const copy = (value: string) =>
    copyText(value).then(
      () => toast(t.copied),
      () => {},
    );
  return (
    <ul className="lines transfer">
      {rows.map(([label, shown, value]) => (
        <li key={label}>
          <button
            type="button"
            className="line tap"
            aria-label={`${t.copy} ${label}: ${shown}`}
            onClick={() => copy(value)}
          >
            <span className="what">
              <small>{label}</small>
              {shown}
            </span>
            <Copy size={18} className="faint" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
