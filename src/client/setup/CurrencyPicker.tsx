import { ChevronDown } from 'lucide-react';
import { useCopy } from '../i18n';
import { symbolOf } from '../money';

/** Looks like the plain symbol, with the phone's own menu behind it. */
export function CurrencyPicker(props: {
  value: string;
  options: string[];
  onChange: (currency: string) => void;
}) {
  const { t } = useCopy();
  return (
    <span className="currency-picker">
      <span aria-hidden>{symbolOf(props.value)}</span>
      <ChevronDown size={16} aria-hidden />
      <select
        aria-label={t.currency}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        {props.options.map((code) => (
          <option key={code} value={code}>
            {code} ({symbolOf(code)})
          </option>
        ))}
      </select>
    </span>
  );
}
