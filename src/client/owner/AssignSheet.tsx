import { useEffect, useState } from 'react';
import type { BonView } from '../../shared/api';
import { type Line, personState, slotCents, unclaimed } from '../../shared/split';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { Sheet } from '../Sheet';
import { ink, names } from '../ui';

/** Gives what nobody picked to someone, one piece at a time, until there is nothing left. */
export function AssignSheet(props: {
  bon: BonView;
  line: Line;
  onClose: () => void;
  onSave: (ids: string[]) => Promise<boolean>;
}) {
  const { bon, line, onClose } = props;
  const { t, lang } = useCopy();
  const [on, setOn] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const free = unclaimed(bon).filter((u) => u.line.id === line.id);
  useEffect(() => {
    if (!free.length) onClose();
  }, [free.length, onClose]);
  if (!free[0]) return null;
  // They are looking at an amount to pay, which has to stay as it is.
  const paying = bon.people.filter((p) => personState(bon, p) === 'pending');
  const able = bon.people.filter((p) => !paying.includes(p)).map((p) => p.id);
  const toggle = (id: string) => setOn(on.includes(id) ? on.filter((x) => x !== id) : [...on, id]);
  const all = able.length > 0 && able.every((id) => on.includes(id));
  const save = async () => {
    setBusy(true);
    if (await props.onSave(on)) setOn([]);
    setBusy(false);
  };
  const what = free.length > 1 ? t.oneOf(free.length, line.name) : line.name;
  return (
    <Sheet title={`${what} · ${formatCents(slotCents(line, free[0].slot))}`} onClose={onClose}>
      <p className="note">{t.whose}</p>
      <div className="split">
        {bon.people.map((p) => (
          <button
            type="button"
            key={p.id}
            className="chip"
            style={ink(p.color)}
            aria-pressed={on.includes(p.id)}
            disabled={paying.includes(p)}
            onClick={() => toggle(p.id)}
          >
            {p.owner ? t.onMe : p.name}
          </button>
        ))}
        {able.length === bon.people.length && able.length > 2 && (
          <button
            type="button"
            className="chip"
            aria-pressed={all}
            onClick={() => setOn(all ? [] : able)}
          >
            {t.wholeTable}
          </button>
        )}
      </div>
      {paying.length > 0 && (
        <p className="note">{t.payFirst(names(paying, lang), paying.length > 1)}</p>
      )}
      <div className="row">
        <button type="button" className="plain" onClick={onClose}>
          {t.close}
        </button>
        <button type="button" className="primary grow" disabled={!on.length || busy} onClick={save}>
          {t.save}
        </button>
      </div>
    </Sheet>
  );
}
