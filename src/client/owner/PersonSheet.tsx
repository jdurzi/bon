import { Bell, Check, Gift, RotateCcw, Undo2 } from 'lucide-react';
import { useState } from 'react';
import type { BonView } from '../../shared/api';
import { type GroupState, hasPicks, lineShare, treated } from '../../shared/split';
import { Cost, hadBy, ItemList, type OnTreat, PaidBefore, TreatList } from '../BillLines';
import { useCopy } from '../i18n';
import { formatCents, money } from '../money';
import { Sheet } from '../Sheet';
import { names } from '../ui';
import type { Payer } from './payers';

/** Everything about one payer: what they had, what they owe, and every step forward or back in words. */
export function PersonSheet({
  bon,
  payer,
  onClose,
  onMove,
  onTreat,
  onRemind,
}: {
  bon: BonView;
  payer: Payer;
  onClose: () => void;
  onMove: (state: GroupState) => void;
  onTreat: OnTreat;
  onRemind: (message: string) => void;
}) {
  const { t, lang } = useCopy();
  const { people, state, cents, before } = payer;
  const ids = people.map((p) => p.id);
  const isOwner = people.some((p) => p.owner);
  const canTreat = !isOwner && state === 'picking' && bon.people.some((p) => p.owner);
  const had = hadBy(bon, ids);
  const who = names(people, lang);
  const reminder =
    state === 'pending' || !hasPicks(bon)
      ? t.remindPay(who, money(cents, bon.currency), bon.title)
      : t.remindPick(who, bon.title, people.length > 1);
  const undoPick = isOwner ? t.pickAgain : t.reopen;
  const back = before !== null ? t.dropExtra : hasPicks(bon) ? undoPick : t.notYet;
  const [treating, setTreating] = useState(
    () => canTreat && bon.lines.some((l) => treated(bon, l).some((p) => ids.includes(p.id))),
  );
  return (
    <Sheet title={who} onClose={onClose}>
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
      <div className="undo">
        {state !== 'paid' && !isOwner && (
          <button type="button" className="plain" onClick={() => onRemind(reminder)}>
            <Bell size={18} aria-hidden />
            {t.remind}
          </button>
        )}
        {canTreat && !treating && had.length > 0 && (
          <button type="button" className="plain" onClick={() => setTreating(true)}>
            <Gift size={18} aria-hidden />
            {t.payFor(who)}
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
            {back}
          </button>
        )}
      </div>
      {state === 'pending' && <p className="ask">{t.inBank(money(cents, bon.currency))}</p>}
      <div className="row">
        <button
          type="button"
          className={state === 'pending' ? 'plain' : 'plain grow'}
          onClick={onClose}
        >
          {t.close}
        </button>
        {state === 'pending' && (
          <button type="button" className="primary grow" onClick={() => onMove('paid')}>
            <Check size={20} strokeWidth={2.5} aria-hidden />
            {t.received}
          </button>
        )}
      </div>
    </Sheet>
  );
}
