import { useState } from 'react';
import { isCurrency } from '../../shared/money';
import { useCopy } from '../i18n';

const MOST = 6;

/** For the rare bill in a currency Bon has not seen from this owner yet. */
export function CurrencySearch({ onPick }: { onPick: (currency: string) => void }) {
  const { t, lang } = useCopy();
  const [text, setText] = useState('');
  const names = new Intl.DisplayNames(lang, { type: 'currency' });
  const wanted = text.trim().toLowerCase();
  const found = Intl.supportedValuesOf('currency')
    .filter(isCurrency)
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .filter(({ code, name }) => `${code} ${name}`.toLowerCase().includes(wanted));
  return (
    <>
      <input
        className="field tall"
        type="search"
        aria-label={t.findCurrency}
        placeholder={t.findCurrency}
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
      />
      <ul className="lines">
        {wanted &&
          found.slice(0, MOST).map(({ code, name }) => (
            <li key={code}>
              <button type="button" className="line tap" onClick={() => onPick(code)}>
                <span className="what">{name}</span>
                <span className="faint">{code}</span>
              </button>
            </li>
          ))}
      </ul>
    </>
  );
}
