import { Gift } from 'lucide-react';
import { useState } from 'react';
import type { BonView } from '../../shared/api';
import {
  isTreat,
  type Line,
  type Person,
  personState,
  slotCents,
  slotPeople,
  slotsOf,
  toppedUp,
} from '../../shared/split';
import { Cost, hadBy, type OnTreat, TreatList } from '../BillLines';
import { useCopy } from '../i18n';
import { Sheet } from '../Sheet';
import { ink } from '../ui';

/** The exception, kept out of the way: first who, then what. */
export function PayForOthers({
  bon,
  us,
  onTreat,
  onGive,
  onTakeBack,
}: {
  bon: BonView;
  us: Person[];
  onTreat: OnTreat;
  /** Takes a free piece for someone and pays for it. */
  onGive: (line: Line, personId: string) => Promise<boolean>;
  onTakeBack: (line: Line, slot: number, personId: string) => Promise<boolean>;
}) {
  const { t } = useCopy();
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const [given, setGiven] = useState<{ lineId: string; personId: string }[]>([]);
  const others = bon.people.filter(
    (p) =>
      !us.includes(p) && personState(bon, p) !== 'paid' && !(p.groupId && toppedUp(bon, p.groupId)),
  );
  if (!others.length && !open) return null;
  const chosen = others.find((p) => p.id === who);
  const close = () => {
    setOpen(false);
    setWho('');
    setGiven([]);
  };
  // Pieces nobody has yet; someone whose amount is fixed cannot get more.
  const free =
    chosen && personState(bon, chosen) === 'picking'
      ? bon.lines
          .filter((l) => !l.table && !hadBy(bon, [chosen.id]).includes(l))
          .flatMap((l) => {
            const slot = slotsOf(l).find((s) => !slotPeople(bon, l, s).length);
            return slot === undefined ? [] : [{ line: l, slot }];
          })
      : [];
  const giveFree = async (line: Line, personId: string) => {
    setBusy(true);
    if (await onGive(line, personId)) setGiven([...given, { lineId: line.id, personId }]);
    setBusy(false);
  };
  // Something added here a moment ago goes back to free, instead of ending up on their bill.
  const change: OnTreat = async (line, ids, on) => {
    const g = given.find((x) => x.lineId === line.id && ids.includes(x.personId));
    const slot = g && slotsOf(line).find((s) => isTreat(bon, line, s, g.personId));
    if (on || !g || slot === undefined) return onTreat(line, ids, on);
    if (await onTakeBack(line, slot, g.personId)) setGiven(given.filter((x) => x !== g));
  };
  return (
    <>
      <div className="after pay-other">
        <button type="button" className="plain" onClick={() => setOpen(true)}>
          <Gift size={16} aria-hidden />
          {t.payOther}
        </button>
      </div>
      {open && (
        <Sheet title={t.payOther} onClose={close}>
          <p className="note">{t.forWhom}</p>
          <div className="split">
            {others.map((p) => (
              <button
                type="button"
                key={p.id}
                className="chip"
                style={ink(p.color)}
                aria-pressed={p === chosen}
                onClick={() => setWho(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
          {chosen && (
            <ul className="lines">
              <TreatList bon={bon} people={[chosen]} onTreat={change} />
              {free.map(({ line, slot }) => (
                <li key={line.id} className="line">
                  <span className="what">{line.name}</span>
                  <Cost mine={null} full={slotCents(line, slot)} />
                  <button
                    type="button"
                    className="chip treat-chip"
                    aria-pressed={false}
                    aria-label={`${t.treat}: ${line.name}`}
                    disabled={busy}
                    onClick={() => giveFree(line, chosen.id)}
                  >
                    <Gift size={16} aria-hidden />
                    {t.treat}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="row">
            <button type="button" className="primary grow" onClick={close}>
              {t.ready}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
