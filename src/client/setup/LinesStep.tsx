import { ArrowRight, Camera, Check, Minus, Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { Sheet } from '../Sheet';
import { Paper, Rule } from '../ui';
import { CurrencyPicker } from './CurrencyPicker';
import { type DraftLine, isBlank, newLine } from './draft';
import { LineEditor } from './LineEditor';
import { PhotoButton } from './PhotoButton';
import { Steps } from './Steps';
import type { StepProps } from './step';
import { TitleField } from './TitleField';
import type { Photos } from './usePhotos';

/** The lines of the receipt, next to its photos, until they add up to the total. */
export function LinesStep(props: StepProps & { photos: Photos; canRead: boolean }) {
  const { draft, checked, update, busy, onNext, footer, photos } = props;
  const { t } = useCopy();
  const total = useId();
  const [shown, setShown] = useState('');
  /** The line being changed; the others stay folded. */
  const [open, setOpen] = useState('');
  const { totalCents, missing, adds } = checked;
  const change = (id: string, to: Partial<DraftLine>) =>
    update({ lines: draft.lines.map((l) => (l.id === id ? { ...l, ...to } : l)) });
  /** Why the bill is not right yet. */
  const problem = () => {
    if (adds && !draft.title.trim()) return t.title;
    if (checked.badQty) return t.qtyRange;
    if (totalCents === null) return checked.linesOk ? t.needTotal : '';
    if (missing > 0) return t.tooLittle(formatCents(missing));
    return missing < 0 ? t.tooMuch(formatCents(-missing)) : '';
  };
  const ready = adds && !!draft.title.trim();
  const canSettle = checked.linesOk && totalCents !== null && missing !== 0;
  /** A bit of service, a rounded tip: whatever is missing goes to everyone. */
  const settle = () =>
    update({
      lines: [
        ...draft.lines.filter((x) => !isBlank(x)),
        {
          ...newLine(),
          name: missing > 0 ? t.other : t.discount,
          price: formatCents(missing),
          table: true,
        },
      ],
    });
  const fix = useRef<HTMLButtonElement>(null);
  const add = () => {
    const line = newLine();
    update({ lines: [...draft.lines, line] });
    setOpen(line.id);
  };
  return (
    <>
      <Paper>
        <header className="head">
          <Steps step={0} count={props.steps} />
          <TitleField value={draft.title} onChange={(title) => update({ title })} />
        </header>
        <div className="photos" data-empty={!photos.photos.length}>
          {photos.photos.map((url, i) => (
            <button
              type="button"
              key={url}
              onClick={() => setShown(url)}
              aria-label={`${t.photo} ${i + 1}`}
            >
              <img src={url} alt="" />
            </button>
          ))}
          <PhotoButton photos={photos} canRead={props.canRead} className="add" label={t.addPhoto}>
            <Camera size={20} aria-hidden />
          </PhotoButton>
          {photos.reading && (
            <span className="reading" role="status">
              {t.reading}
            </span>
          )}
        </div>
        <Rule />
        <ul className="editor">
          {draft.lines.map((line) => (
            <LineEditor
              key={line.id}
              line={line}
              open={open === line.id}
              onOpen={() => setOpen(open === line.id ? '' : line.id)}
              autoFocus={draft.lines.length > 1 && isBlank(line)}
              onChange={(to) => change(line.id, to)}
              onRemove={() => update({ lines: draft.lines.filter((l) => l.id !== line.id) })}
            />
          ))}
        </ul>
        <button type="button" className="outline wide" onClick={add}>
          <Plus size={18} aria-hidden />
          {t.addLine}
        </button>
        <Rule />
        <div className="line sum big">
          <label htmlFor={total}>{t.total}</label>
          {props.currencies.length > 1 && (
            <CurrencyPicker
              value={draft.currency}
              options={props.currencies}
              onChange={props.onCurrency}
            />
          )}
          <input
            id={total}
            className="num total-field"
            placeholder={draft.typed ? formatCents(checked.sum) : formatCents(0)}
            value={draft.total}
            onChange={(e) => update({ total: e.target.value })}
            onFocus={(e) => e.target.select()}
            onBlur={() =>
              draft.total.trim() &&
              totalCents !== null &&
              update({ total: formatCents(totalCents) })
            }
          />
        </div>
        {canSettle && (
          <button ref={fix} type="button" className="outline wide" onClick={settle}>
            {missing > 0 ? <Plus size={18} aria-hidden /> : <Minus size={18} aria-hidden />}
            {(missing > 0 ? t.addRest : t.takeOff)(formatCents(Math.abs(missing)))}
          </button>
        )}
        {footer}
      </Paper>
      <div className="bar">
        <span className="balance" data-ok={ready} role="status">
          {ready && <Check size={18} aria-hidden />}
          {canSettle ? (
            <button
              type="button"
              onClick={() => fix.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })}
            >
              {problem()}
            </button>
          ) : ready ? (
            t.adds
          ) : (
            problem()
          )}
        </span>
        <button
          type="button"
          className="primary"
          disabled={!ready || busy || photos.reading}
          onClick={() => onNext()}
        >
          {t.next}
          <ArrowRight size={20} aria-hidden />
        </button>
      </div>
      {shown && (
        <Sheet title={t.photo} onClose={() => setShown('')}>
          <img className="big-photo" src={shown} alt={t.photo} />
          <button type="button" className="plain" onClick={() => setShown('')}>
            {t.close}
          </button>
        </Sheet>
      )}
    </>
  );
}
