import { ArrowRight, Camera, Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { Paper, Rule, Sheet } from '../ui';
import { type DraftLine, isBlank, newLine } from './draft';
import { LineEditor } from './LineEditor';
import { PhotoButton } from './PhotoButton';
import { Steps } from './Steps';
import type { StepProps } from './step';
import type { Photos } from './usePhotos';

/** The lines of the receipt, next to its photos, until they add up to the total. */
export function LinesStep(props: StepProps & { photos: Photos; canRead: boolean }) {
  const { draft, checked, update, busy, onNext, footer, photos } = props;
  const { t } = useCopy();
  const [shown, setShown] = useState('');
  const { totalCents, missing, adds } = checked;
  const change = (id: string, to: Partial<DraftLine>) =>
    update({ lines: draft.lines.map((l) => (l.id === id ? { ...l, ...to } : l)) });
  /** Why the bill is not right yet. */
  const problem = () => {
    if (checked.badQty) return t.qtyRange;
    if (totalCents === null) return checked.linesOk ? t.needTotal : '';
    if (missing > 0) return t.tooLittle(formatCents(missing));
    return missing < 0 ? t.tooMuch(formatCents(-missing)) : '';
  };
  return (
    <>
      <Paper>
        <header className="head">
          <Steps step={0} />
          <input
            className="title-field"
            aria-label={t.title}
            placeholder={t.title}
            value={draft.title}
            maxLength={60}
            onChange={(e) => update({ title: e.target.value })}
          />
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
          {props.canRead && (
            <PhotoButton photos={photos} className="add" label={t.addPhoto}>
              <Camera size={20} aria-hidden />
            </PhotoButton>
          )}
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
              autoFocus={draft.lines.length > 1 && isBlank(line)}
              onChange={(to) => change(line.id, to)}
              onRemove={() => update({ lines: draft.lines.filter((l) => l.id !== line.id) })}
            />
          ))}
        </ul>
        <button
          type="button"
          className="outline wide"
          onClick={() => update({ lines: [...draft.lines, newLine()] })}
        >
          <Plus size={18} aria-hidden />
          {t.addLine}
        </button>
        <Rule />
        <label className="line sum big">
          <span>{t.total}</span>
          <input
            className="num total-field"
            placeholder="0,00"
            value={draft.total}
            onChange={(e) => update({ total: e.target.value })}
            onFocus={(e) => e.target.select()}
            onBlur={() => totalCents !== null && update({ total: formatCents(totalCents) })}
          />
        </label>
        {footer}
      </Paper>
      <div className="bar">
        <span className="balance num" data-ok={adds} role="status">
          {adds && <Check size={18} aria-hidden />}
          {adds ? t.adds : problem()}
        </span>
        <button
          type="button"
          className="primary"
          disabled={
            !draft.title.trim() || !checked.linesOk || totalCents === null || busy || photos.reading
          }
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
