import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useCopy } from '../i18n';
import type { usePaymentMethods } from './usePaymentMethods';

type Props = Pick<ReturnType<typeof usePaymentMethods>, 'rows' | 'removeMethod'>;

export function PaymentMethods({ rows, removeMethod }: Props) {
  const { t } = useCopy();
  const [open, setOpen] = useState('');
  return (
    <ul className="lines ways">
      {rows.map((row) => {
        const { way, note } = row;
        return (
          <li key={way.kind + way.value}>
            <button
              type="button"
              className="line tap"
              aria-expanded={open === way.value}
              onClick={() => setOpen(open === way.value ? '' : way.value)}
            >
              <span className="what">
                {way.label}
                <small>
                  {[way.kind !== 'text' && way.shown, note].filter(Boolean).join(' · ')}
                </small>
              </span>
              <ChevronDown size={18} className="faint" aria-hidden />
            </button>
            {open === way.value && (
              <button type="button" className="quiet warn" onClick={() => void removeMethod(row)}>
                {t.remove}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
