import { Share } from 'lucide-react';
import { useState } from 'react';
import type { Way } from '../../shared/ways';
import { useCopy } from '../i18n';
import { NOTHING, readTyped, WayField } from '../owner/WayField';
import { Paper } from '../ui';
import { Steps } from './Steps';
import type { StepProps } from './step';

/** Only for the first bill in a currency: from then on Bon knows. */
export function PayStep(
  props: StepProps & { onBack: () => void; onPay: (way: Way | null) => void },
) {
  const { draft, steps, busy, footer, onPay } = props;
  const { t } = useCopy();
  const [typed, setTyped] = useState(NOTHING);
  const { way, ready } = readTyped(typed, draft.currency, true);
  return (
    <>
      <Paper>
        <header className="head">
          <Steps step={2} count={steps} />
          <h1>{t.askWay}</h1>
        </header>
        <WayField
          label={t.askWay}
          typed={typed}
          onChange={setTyped}
          currency={draft.currency}
          onCurrency={props.onCurrency}
        />
        {!typed.text && (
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
