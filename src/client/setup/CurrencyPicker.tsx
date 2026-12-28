import { ChevronDown } from 'lucide-react';
import { useCopy } from '../i18n';
import { currencies, symbolOf } from '../money';

/** Looks like the plain symbol, with the phone's own menu behind it. */
export function CurrencyPicker(props: { value: string; onChange: (currency: string) => void }) {
  const { t } = useCopy();
  // A bill keeps its currency, also when it is no longer one of the settings.
  const options = [...new Set([...currencies, props.value])];
  return (
    <span className="currency-picker">
      <span aria-hidden>{symbolOf(props.value)}</span>
      <ChevronDown size={16} aria-hidden />
      <select
        aria-label={t.currency}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        {options.map((code) => (
          <option key={code} value={code}>
            {code} ({symbolOf(code)})
          </option>
        ))}
      </select>
    </span>
  );
}
