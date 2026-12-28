import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formats, recognise } from '../../shared/way-formats';
import { currencyOf, type PaymentMethod, supportsCurrency } from '../../shared/ways';
import { useCopy } from '../i18n';
import { currencyName } from '../money';

type Typed = { text: string; name: string; asText?: boolean };
const NOTHING: Typed = { text: '', name: '' };

/** What was typed so far, and whether that is a way to pay a bill in this currency. */
export function usePaymentField(currency: string, forBill: boolean) {
  const [typed, onChange] = useState(NOTHING);
  const { text, name, asText } = typed;
  const found =
    asText && formats.text.isValid(text.trim())
      ? { kind: 'text' as const, value: text.trim() }
      : recognise(text, currency);
  const named = !!found && !!formats[found.kind].named;
  const way: PaymentMethod | null = found && { ...found, name: named ? name.trim() : '' };
  const clash = forBill && way && !supportsCurrency(way, currency) ? currencyOf(way) : undefined;
  return {
    field: { typed, onChange, currency, way, named, clash },
    clear: () => onChange(NOTHING),
    way,
    ready: !!way && !clash && (!named || !!way.name),
  };
}

/** True once someone stops typing, so nothing is called wrong halfway. */
function useSettled(text: string) {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 700);
    return () => clearTimeout(timer);
  }, [text]);
  return settled === text;
}

/** One question for every way to be paid: paste it, and Bon sees what it is. */
export function WayField(props: {
  field: ReturnType<typeof usePaymentField>['field'];
  /** Lets the owner say the bill was in another currency; a way to pay never decides that. */
  onCurrency?: (currency: string) => void;
}) {
  const { onCurrency, field } = props;
  const { typed, onChange, currency, way, named, clash } = field;
  const { t, lang } = useCopy();
  const settled = useSettled(typed.text);
  const label = way && formats[way.kind].present(way.value).label;
  const examples = { EUR: t.wayLikeEuro, AUD: t.wayLikeAud }[currency] ?? t.wayLike;
  return (
    <>
      <input
        className="field tall"
        aria-label={t.askWay}
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        value={typed.text}
        onChange={(e) => onChange({ ...typed, asText: false, text: e.target.value })}
        autoFocus
      />
      <div role="status">
        {clash ? (
          <div className="clash">
            <b>{t.wayOnly(label ?? '', currencyName(clash, lang))}</b>
            <p>{t.billIn(currencyName(currency, lang))}</p>
            {onCurrency && (
              <button type="button" className="quiet" onClick={() => onCurrency(clash)}>
                {t.billWasIn(currencyName(clash, lang))}
              </button>
            )}
          </div>
        ) : way ? (
          <p className="known">
            <Check size={20} strokeWidth={2.5} aria-hidden />
            {way.kind === 'text' ? t.wayAsTyped : label}
          </p>
        ) : (
          <p className="note">{typed.text.trim() ? settled && t.wayWhole : examples}</p>
        )}
      </div>
      {!way &&
        settled &&
        /^[\p{L}]+$/u.test(typed.text.trim()) &&
        formats.text.isValid(typed.text.trim()) && (
          <button
            type="button"
            className="quiet"
            onClick={() => onChange({ ...typed, asText: true })}
          >
            {t.useAsText}
          </button>
        )}
      {named && !clash && (
        <label className="named">
          {t.wayName}
          <input
            className="field tall"
            autoComplete="name"
            maxLength={140}
            value={typed.name}
            onChange={(e) => onChange({ ...typed, name: e.target.value })}
          />
        </label>
      )}
    </>
  );
}
