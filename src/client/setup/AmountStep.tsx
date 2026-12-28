import { ArrowRight } from 'lucide-react';
import { useRef } from 'react';
import { useCopy } from '../i18n';
import { formatCents, symbolOf } from '../money';
import { Paper, Rule } from '../ui';
import { CurrencyPicker } from './CurrencyPicker';
import { Steps } from './Steps';
import type { StepProps } from './step';

/** One plain amount for everyone. */
export function AmountStep(props: StepProps) {
  const { draft, checked, update, busy, onNext, footer } = props;
  const { t } = useCopy();
  const amount = useRef<HTMLInputElement>(null);
  const { totalCents } = checked;
  return (
    <>
      <Paper>
        <header className="head">
          <Steps step={0} count={props.steps} />
          <input
            className="title-field"
            aria-label={t.title}
            placeholder={t.title}
            value={draft.title}
            maxLength={60}
            autoFocus
            onChange={(e) => update({ title: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && amount.current?.focus()}
          />
        </header>
        <Rule />
        <div className="plain-amount">
          <span className="currency">
            {props.currencies.length > 1 ? (
              <CurrencyPicker
                value={draft.currency}
                options={props.currencies}
                onChange={props.onCurrency}
              />
            ) : (
              symbolOf(draft.currency)
            )}
          </span>
          <input
            ref={amount}
            className="num"
            inputMode="decimal"
            aria-label={t.amount}
            placeholder={formatCents(0)}
            value={draft.total}
            style={{ width: `${Math.max(4, draft.total.length)}ch` }}
            onFocus={(e) => e.target.select()}
            onChange={(e) => update({ total: e.target.value.replace(/[^\d.,]/g, '') })}
            onBlur={() => totalCents !== null && update({ total: formatCents(totalCents) })}
          />
        </div>
        {footer}
      </Paper>
      <div className="bar">
        <button
          type="button"
          className="primary wide"
          disabled={!draft.title.trim() || !checked.adds || busy}
          onClick={() => onNext()}
        >
          {t.next}
          <ArrowRight size={20} aria-hidden />
        </button>
      </div>
    </>
  );
}
