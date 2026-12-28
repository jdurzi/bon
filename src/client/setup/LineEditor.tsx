import { Check, Minus, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { parseMoney } from '../../shared/money';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { type DraftLine, isQty } from './draft';

export function LineEditor(props: {
  line: DraftLine;
  open: boolean;
  onOpen: () => void;
  autoFocus: boolean;
  onChange: (change: Partial<DraftLine>) => void;
  onRemove: () => void;
}) {
  const { t } = useCopy();
  const { line, onChange } = props;
  const qty = Number(line.qty) || 1;
  const cents = parseMoney(line.price);
  const complete = !!line.name.trim() && cents !== null && isQty(Number(line.qty));
  if (!props.open && complete)
    return (
      <li>
        <button type="button" className="line tap" aria-expanded={false} onClick={props.onOpen}>
          <span className="what">
            {qty > 1 && <span className="num">{qty}× </span>}
            {line.name}
            {line.table && <small>{t.table}</small>}
          </span>
          <span className="cost num">{formatCents(cents)}</span>
          <Pencil size={16} className="faint" aria-hidden />
        </button>
      </li>
    );
  return (
    // Working in a line keeps it open, also once it happens to be complete halfway.
    <li data-open onFocus={() => props.open || props.onOpen()}>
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
          placeholder={formatCents(0)}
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
        {complete && (
          <button
            type="button"
            className="icon-btn"
            aria-label={`${t.ready} ${line.name}`}
            onClick={props.onOpen}
          >
            <Check size={20} aria-hidden />
          </button>
        )}
      </div>
    </li>
  );
}
