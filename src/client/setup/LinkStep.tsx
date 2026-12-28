import { Check, Link as LinkIcon, Share } from 'lucide-react';
import type { Me } from '../../shared/api';
import { isLink, tidyLink } from '../../shared/pay-link';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { LinkField, Paper, Rule } from '../ui';
import { Steps } from './Steps';
import type { StepProps } from './step';

export function LinkStep(props: StepProps & { me: Me; shared: boolean; onBack: () => void }) {
  const { draft, checked, update, busy, onNext, footer, me } = props;
  const { t } = useCopy();
  const { missing, adds } = checked;
  const link = tidyLink(draft.payUrl);
  const canPay = isLink(link) || (!link && !!me.iban);
  return (
    <>
      <Paper>
        <header className="head">
          <Steps step={2} />
          <h1>{t.link}</h1>
        </header>
        <Rule />
        <LinkField
          value={draft.payUrl}
          onChange={(payUrl) => update({ payUrl })}
          autoFocus={!draft.payUrl}
        />
        {me.payUrl && link !== me.payUrl && (
          <div className="split">
            <button type="button" className="chip" onClick={() => update({ payUrl: me.payUrl })}>
              <LinkIcon size={16} aria-hidden />
              {me.payUrl.replace(/^https:\/\//, '')}
            </button>
          </div>
        )}
        {me.iban && !link && <p className="note">{t.ibanOnly}</p>}
        {!adds && (
          <p className="note warn">
            {t.errors.sum}{' '}
            {missing > 0 ? t.tooLittle(formatCents(missing)) : t.tooMuch(formatCents(-missing))}
          </p>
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
          disabled={!canPay || !adds || busy}
          onClick={() => onNext()}
        >
          {props.shared ? <Check size={20} aria-hidden /> : <Share size={20} aria-hidden />}
          {props.shared ? t.save : t.share}
        </button>
      </div>
    </>
  );
}
