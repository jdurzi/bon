import { Minus, Plus, Trash2, UsersRound } from 'lucide-react';
import { parseMoney } from '../../shared/money';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { type DraftLine, isQty } from './draft';

export function LineEditor(props: {
  line: DraftLine;
  autoFocus: boolean;
  onChange: (change: Partial<DraftLine>) => void;
  onRemove: () => void;
}) {
  const { t } = useCopy();
  const { line, onChange } = props;
  const qty = Number(line.qty) || 1;
  const cents = parseMoney(line.price);
  return (
    <li>
      <div className="edit-main">
        <textarea
          className="n"
          rows={1}
          aria-label={t.item}
          placeholder={t.item}
          value={line.name}
          maxLength={80}
          autoFocus={props.autoFocus}
          onChange={(e) => onChange({ name: e.target.value.replace(/\n/g, ' ') })}
        />
        <input
          className="num p"
          aria-label={`${t.price} ${line.name}`}
          placeholder="0,00"
          value={line.price}
          aria-invalid={!!line.price && cents === null}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange({ price: e.target.value })}
          onBlur={() => cents !== null && onChange({ price: formatCents(cents) })}
        />
      </div>
      <div className="edit-tools">
        <span className="stepper">
          <button
            type="button"
            aria-label={`${t.less} ${line.name}`}
            disabled={qty <= 1}
            onClick={() => onChange({ qty: String(qty - 1) })}
          >
            <Minus size={16} aria-hidden />
          </button>
          <input
            className="num"
            inputMode="numeric"
            aria-label={`${t.qty} ${line.name}`}
            aria-invalid={!isQty(Number(line.qty))}
            value={line.qty}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onChange({ qty: e.target.value.replace(/\D/g, '').slice(0, 2) })}
          />
          <button
            type="button"
            aria-label={`${t.more} ${line.name}`}
            disabled={qty >= 50}
            onClick={() => onChange({ qty: String(qty + 1) })}
          >
            <Plus size={16} aria-hidden />
          </button>
        </span>
        <button
          type="button"
          className="chip table-chip"
          aria-pressed={line.table}
          onClick={() => onChange({ table: !line.table })}
        >
          <UsersRound size={16} aria-hidden />
          {t.wholeTable}
        </button>
        <button
          type="button"
          className="icon-btn faint"
          aria-label={`${t.remove} ${line.name}`}
          onClick={props.onRemove}
        >
          <Trash2 size={18} aria-hidden />
        </button>
      </div>
    </li>
  );
}
