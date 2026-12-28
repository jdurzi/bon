import { Share } from 'lucide-react';
import type { PaymentMethod } from '../../shared/ways';
import { useCopy } from '../i18n';
import { usePaymentField, WayField } from '../owner/WayField';
import { Paper } from '../ui';
import { Steps } from './Steps';
import type { StepProps } from './step';

/** Only for the first bill in a currency: from then on Bon knows. */
export function PayStep(
  props: StepProps & { onBack: () => void; onPay: (way: PaymentMethod | null) => void },
) {
  const { draft, steps, busy, footer, onPay } = props;
  const { t } = useCopy();
  const { field, way, ready } = usePaymentField(draft.currency, true);
  return (
    <>
      <Paper>
        <header className="head">
          <Steps step={2} count={steps} />
          <h1>{t.askWay}</h1>
        </header>
        <WayField field={field} onCurrency={props.onCurrency} />
        {!field.typed.text && (
          <button type="button" className="quiet alone" disabled={busy} onClick={() => onPay(null)}>
            {t.notNow}
          </button>
        )}
        {footer}
      </Paper>
      <div className="bar">
        <button type="button" className="plain" onClick={props.onBack}>
          {t.back}
        </button>
        <button
          type="button"
          className="primary grow"
          disabled={!ready || busy}
          onClick={() => onPay(way)}
        >
          <Share size={20} aria-hidden />
          {t.share}
        </button>
      </div>
    </>
  );
}
