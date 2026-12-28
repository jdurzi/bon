import { Gift } from 'lucide-react';
import { useState } from 'react';
import type { BonView } from '../shared/api';
import {
  hasSlot,
  type Line,
  lineShare,
  type Person,
  part,
  slotCents,
  slotPeople,
  slotsOf,
  treated,
} from '../shared/split';
import { useCopy } from './i18n';
import { formatCents } from './money';
import { names } from './ui';

/** Your part of a price, with the full price under it when you only pay for some of it. */
export function Cost({ mine, full }: { mine: number | null; full: number }) {
  const { t } = useCopy();
  return (
    <span className="cost num" data-mine={mine !== null}>
      {formatCents(mine ?? full)}
      {mine !== null && mine !== full && <small>{t.of(formatCents(full))}</small>}
    </span>
  );
}

/** Says who pays when that is not the person who had it. */
export function Treat({ bon, line, ids }: { bon: BonView; line: Line; ids: string[] }) {
  const { t, lang } = useCopy();
  const owner = bon.people.find((p) => p.owner);
  const who = treated(bon, line);
  const text =
    owner && ids.includes(owner.id)
      ? who.length > 0 && t.treatFor(names(who, lang))
      : who.some((p) => ids.includes(p.id)) && t.treatedBy(bon.ownerName);
  return text ? (
    <small className="treat">
      <Gift size={14} aria-hidden />
      {text}
    </small>
  ) : null;
}

/** What these people had, and what each line costs them. */
export function ItemList({ bon, ids }: { bon: BonView; ids: string[] }) {
  return (
    <ul className="lines mine">
      {bon.lines
        .map((l) => [l, lineShare(bon, l, ids)] as const)
        .filter(([l, c]) => c !== 0 || treated(bon, l).some((p) => ids.includes(p.id)))
        .map(([l, c]) => {
          const count = l.table ? 0 : slotsOf(l).filter((s) => hasSlot(bon, l, s, ids)).length;
          return (
            <li key={l.id} className="line">
              <span className="what">
                {count > 1 && <span className="num">{count} </span>}
                {l.name}
                <Treat bon={bon} line={l} ids={ids} />
              </span>
              <span className="num">{formatCents(c)}</span>
            </li>
          );
        })}
    </ul>
  );
}

export function PaidBefore({ cents }: { cents: number }) {
  const { t } = useCopy();
  return (
    <div className="line">
      <span className="what">{t.alreadyPaid}</span>
      <span className="num">−{formatCents(cents)}</span>
    </div>
  );
}

export const hadBy = (bon: BonView, ids: string[]) =>
  bon.lines.filter((l) => !l.table && slotsOf(l).some((s) => hasSlot(bon, l, s, ids)));

export type OnTreat = (line: Line, personIds: string[], on: boolean) => Promise<unknown>;

/** What these people had, each with a switch to put their part on the owner. Table lines are left out. */
export function TreatList({
  bon,
  people,
  onTreat,
}: {
  bon: BonView;
  people: Person[];
  onTreat: OnTreat;
}) {
  const { t } = useCopy();
  const [busy, setBusy] = useState(false);
  const ids = people.map((p) => p.id);
  // What they would pay without the treat.
  const full = (l: Line) =>
    slotsOf(l).reduce((n, s) => {
      const on = slotPeople(bon, l, s);
      return (
        n +
        on.reduce(
          (m, p, i) => m + (ids.includes(p.id) ? part(slotCents(l, s), on.length, i) : 0),
          0,
        )
      );
    }, 0);
  return hadBy(bon, ids).map((l) => {
    const on = treated(bon, l).some((p) => ids.includes(p.id));
    return (
      <li key={l.id} className="line">
        <span className="what">{l.name}</span>
        <Cost mine={lineShare(bon, l, ids)} full={full(l)} />
        <button
          type="button"
          className="chip treat-chip"
          aria-pressed={on}
          aria-label={`${t.treat}: ${l.name}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onTreat(l, ids, !on);
            setBusy(false);
          }}
        >
          <Gift size={16} aria-hidden />
          {t.treat}
        </button>
      </li>
    );
  });
}
