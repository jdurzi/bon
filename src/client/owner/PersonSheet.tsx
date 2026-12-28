import { Check, Gift, RotateCcw, Undo2 } from 'lucide-react';
import { useState } from 'react';
import type { BonView } from '../../shared/api';
import { type GroupState, hasPicks, lineShare, treated } from '../../shared/split';
import { Cost, hadBy, ItemList, type OnTreat, PaidBefore, TreatList } from '../BillLines';
import { useCopy } from '../i18n';
import { formatCents, money } from '../money';
import { names, Sheet } from '../ui';
import type { Payer } from './payers';

/** Everything about one payer: what they had, what they owe, and every step forward or back in words. */
export function PersonSheet({
  bon,
  payer,
  onClose,
  onMove,
  onTreat,
}: {
  bon: BonView;
  payer: Payer;
  onClose: () => void;
  onMove: (state: GroupState) => void;
  onTreat: OnTreat;
}) {
  const { t, lang } = useCopy();
  const { people, state, cents, before } = payer;
  const ids = people.map((p) => p.id);
  const isOwner = people.some((p) => p.owner);
  const canTreat =
    !isOwner && state !== 'paid' && before === null && bon.people.some((p) => p.owner);
  const had = hadBy(bon, ids);
  const [treating, setTreating] = useState(
    () => canTreat && bon.lines.some((l) => treated(bon, l).some((p) => ids.includes(p.id))),
  );
  return (
    <Sheet title={names(people, lang)} onClose={onClose}>
      {canTreat && treating ? (
        <ul className="lines">
          <TreatList bon={bon} people={people} onTreat={onTreat} />
          {bon.lines
            .filter((l) => l.table)
            .map((l) => (
              <li key={l.id} className="line">
                <span className="what">{l.name}</span>
                <Cost mine={null} full={lineShare(bon, l, ids)} />
              </li>
            ))}
        </ul>
      ) : (
        <ItemList bon={bon} ids={ids} />
      )}
      {before !== null && <PaidBefore cents={before} />}
      {!had.length && state === 'picking' && hasPicks(bon) && (
        <p className="note">{t.nothingYet}</p>
      )}
      <div className="line sum big">
        <span>{before !== null ? t.extra : t.total}</span>
        <span className="num">{formatCents(cents)}</span>
      </div>
      {state === 'pending' && (
        <>
          <p className="note">{t.inBank(money(cents))}</p>
          <button type="button" className="primary wide" onClick={() => onMove('paid')}>
            <Check size={20} strokeWidth={2.5} aria-hidden />
            {t.received}
          </button>
        </>
      )}
      {(state !== 'picking' || canTreat) && (
        <div className="undo">
          {canTreat && !treating && had.length > 0 && (
            <button type="button" className="plain" onClick={() => setTreating(true)}>
              <Gift size={18} aria-hidden />
              {t.payFor(names(people, lang))}
            </button>
          )}
          {state === 'paid' && !isOwner && (
            <button type="button" className="plain" onClick={() => onMove('pending')}>
              <Undo2 size={18} aria-hidden />
              {t.notReceived}
            </button>
          )}
          {state !== 'picking' && !(isOwner && !hasPicks(bon)) && (
            <button type="button" className="plain" onClick={() => onMove('picking')}>
              <RotateCcw size={18} aria-hidden />
              {before !== null ? t.dropExtra : hasPicks(bon) ? t.reopen : t.notYet}
            </button>
          )}
          {state === 'picking' && (
            <button type="button" className="plain" onClick={onClose}>
              {t.close}
            </button>
          )}
        </div>
      )}
      {state === 'picking' && !canTreat && (
        <button type="button" className="plain back" onClick={onClose}>
          {t.close}
        </button>
      )}
    </Sheet>
  );
}
