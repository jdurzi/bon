import { useState } from 'react';
import type { BonView } from '../../shared/api';
import { type Line, personState } from '../../shared/split';
import { useCopy } from '../i18n';
import { ink, Sheet } from '../ui';

export function AssignSheet({
  bon,
  line,
  onClose,
  onSave,
}: {
  bon: BonView;
  line: Line;
  onClose: () => void;
  onSave: (ids: string[]) => void;
}) {
  const { t } = useCopy();
  const [on, setOn] = useState<string[]>([]);
  return (
    <Sheet title={line.name} onClose={onClose}>
      <p className="note">{t.whose}</p>
      <div className="split">
        {bon.people.map((p) => (
          <button
            type="button"
            key={p.id}
            className="chip"
            style={ink(p.color)}
            aria-pressed={on.includes(p.id)}
            disabled={personState(bon, p) !== 'picking'}
            onClick={() => setOn(on.includes(p.id) ? on.filter((x) => x !== p.id) : [...on, p.id])}
          >
            {p.name}
          </button>
        ))}
      </div>
      <div className="row">
        <button type="button" className="plain" onClick={onClose}>
          {t.cancel}
        </button>
        <button
          type="button"
          className="primary grow"
          disabled={!on.length}
          onClick={() => onSave(on)}
        >
          {t.save}
        </button>
      </div>
    </Sheet>
  );
}
