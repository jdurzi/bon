import { ChevronDown, Copy } from 'lucide-react';
import { useState } from 'react';
import type { Transfer } from '../../shared/accounts';
import { paymentText } from '../../shared/pay-link';
import { useCopy } from '../i18n';
import { useToast } from '../toasts';
import { copyText } from '../ui';

/** Works from any bank account: everything a transfer needs, each with one tap to copy. */
export function TransferDetails(props: {
  transfer: Transfer;
  text: string;
  /** With a payment link above it, this stays folded away. */
  folded: boolean;
}) {
  const { t } = useCopy();
  const { transfer } = props;
  const copy = t.accounts[transfer.kind];
  const toast = useToast();
  const [open, setOpen] = useState(!props.folded);
  if (!open)
    return (
      <button type="button" className="plain" aria-expanded={false} onClick={() => setOpen(true)}>
        {copy.instead}
        <ChevronDown size={18} aria-hidden />
      </button>
    );
  const text = paymentText(props.text);
  const rows = [
    { label: copy.value, shown: transfer.shown, value: transfer.value },
    !copy.compare && { label: copy.name, shown: transfer.name, value: transfer.name },
    { label: t.reference, shown: text, value: text },
  ].filter((row) => row !== false);
  const take = (value: string) =>
    copyText(value).then(
      () => toast(t.copied),
      () => {},
    );
  return (
    <>
      <ul className="lines transfer">
        {rows.map(({ label, shown, value }) => (
          <li key={label}>
            <button
              type="button"
              className="line tap"
              aria-label={`${t.copy} ${label}: ${shown}`}
              onClick={() => take(value)}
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
      {copy.compare && <p className="note">{copy.compare(transfer.name)}</p>}
    </>
  );
}
