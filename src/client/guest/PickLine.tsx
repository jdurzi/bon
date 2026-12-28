import { Check, Lock, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import type { BonView } from '../../shared/api';
import {
  hasSlot,
  isTreat,
  type Line,
  lineShare,
  type Person,
  slotCents,
  slotLocked,
  slotPaid,
  slotPeople,
  slotsOf,
} from '../../shared/split';
import { Cost, Treat } from '../BillLines';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { Avatars, ink } from '../ui';

/** free: any piece nobody has; which one is up to the server. */
export type OnClaim = (
  line: Line,
  slot: number,
  personIds: string[],
  on: boolean,
  free?: boolean,
) => void;

export function PickLine({
  bon,
  line,
  us,
  onClaim,
}: {
  bon: BonView;
  line: Line;
  us: Person[];
  onClaim: OnClaim;
}) {
  const { t } = useCopy();
  const ids = us.map((p) => p.id);
  const slots = slotsOf(line).filter((s) => !slotPaid(bon, line, s));
  const isMine = (s: number) => hasSlot(bon, line, s, ids);
  const mine = slots.some(isMine);
  const single = line.qty === 1;
  // Someone else pays for this one, so it cannot be let go here.
  const gift = (s: number) => ids.some((id) => isTreat(bon, line, s, id));
  const toggle = (s: number) => onClaim(line, s, ids, !isMine(s));
  const describe = (s: number) => {
    const who = slotPeople(bon, line, s).map((p) => p.name);
    if (!who.length) return t.free;
    return [...who, ...(slotLocked(bon, line, s) ? [t.fixed] : [])].join(', ');
  };
  const nextFree = slots.find((s) => !slotPeople(bon, line, s).length);
  const cents = slots.reduce((n, s) => n + slotCents(line, s), 0);
  const locked = single ? slotLocked(bon, line, 0) || gift(0) : nextFree === undefined;
  const others = single ? slotPeople(bon, line, 0).filter((p) => !ids.includes(p.id)) : [];
  const ours = single ? slotPeople(bon, line, 0).filter((p) => ids.includes(p.id)) : [];
  // A couple can take one of them off a shared piece; that only matters when others share it too.
  const adjustable =
    us.length > 1
      ? slots.filter(
          (s) =>
            isMine(s) &&
            !gift(s) &&
            !slotLocked(bon, line, s) &&
            slotPeople(bon, line, s).some((p) => !ids.includes(p.id)),
        )
      : [];
  return (
    <motion.li
      className="pick"
      style={ink(us[0]!.color)}
      data-mine={mine}
      exit={{ x: '110%', rotate: 3, height: 0, zIndex: 1 }}
      transition={{ duration: 0.45, ease: 'easeIn', height: { delay: 0.35, duration: 0.2 } }}
    >
      <button
        type="button"
        className="item"
        aria-pressed={single ? mine : undefined}
        // With one of them picked, only the circles add and remove: a second tap here would add another.
        disabled={locked || (!single && mine)}
        onClick={() => {
          if (single) toggle(0);
          else if (nextFree !== undefined) onClaim(line, nextFree, ids, true, true);
        }}
      >
        {single ? (
          <span className="slot" data-mine={mine} data-locked={locked}>
            {ours.length ? (
              <Avatars people={ours} small={ours.length > 1} />
            ) : locked ? (
              <Lock size={16} aria-hidden />
            ) : (
              <Plus size={18} aria-hidden />
            )}
          </span>
        ) : (
          <span className="count num">{slots.length}×</span>
        )}
        <span className="what">
          <span className="mark">{line.name}</span>
          {slots.length > 1 && (
            <small>
              {formatCents(slotCents(line, slots[0]!))} {t.each}
            </small>
          )}
          <Treat bon={bon} line={line} ids={ids} />
          {others.length > 0 && <Avatars people={others} small />}
        </span>
        <Cost mine={mine ? lineShare(bon, line, ids) : null} full={cents} />
      </button>
      {!single && (
        <div className="slots">
          {slots.map((s) => {
            const on = slotPeople(bon, line, s);
            return (
              <button
                type="button"
                key={s}
                className="slot"
                data-mine={isMine(s)}
                data-locked={slotLocked(bon, line, s)}
                data-taken={on.length > 0}
                aria-pressed={isMine(s)}
                aria-label={`${line.name} ${s + 1}: ${describe(s)}`}
                disabled={slotLocked(bon, line, s) || gift(s)}
                onClick={() => toggle(s)}
              >
                {on.length ? (
                  <Avatars people={on} small={on.length > 1} />
                ) : (
                  <Plus size={18} aria-hidden />
                )}
              </button>
            );
          })}
        </div>
      )}
      {adjustable.map((s) => (
        <div key={s} className="split who-shares">
          <p className="note">{t.whoShares}</p>
          {adjustable.length > 1 && <span className="num faint">{s + 1}</span>}
          {us.map((p) => {
            const on = slotPeople(bon, line, s).some((x) => x.id === p.id);
            return (
              <button
                type="button"
                key={p.id}
                className="chip"
                style={ink(p.color)}
                aria-pressed={on}
                onClick={() => onClaim(line, s, [p.id], !on)}
              >
                {on && <Check size={16} strokeWidth={3} aria-hidden />}
                {p.name}
              </button>
            );
          })}
        </div>
      ))}
    </motion.li>
  );
}
