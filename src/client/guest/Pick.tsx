import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { type RefObject, useRef, useState } from 'react';
import type { BonView } from '../../shared/api';
import {
  hasSlot,
  type Line,
  linePaid,
  lineShare,
  members,
  owed,
  personState,
  slotLocked,
  slotPeople,
  slotsOf,
} from '../../shared/split';
import { api } from '../api';
import { Cost, ItemList, Treat } from '../BillLines';
import { putBon } from '../cache';
import { useCopy } from '../i18n';
import { useFail } from '../toasts';
import { Amount, Avatars, names, Paper, Section, Sheet } from '../ui';
import { PayForOthers } from './PayForOthers';
import { type OnClaim, PickLine } from './PickLine';

export function Pick({
  bon,
  token,
  group,
  waiting,
  signedIn,
  onLeave,
}: {
  bon: BonView;
  token: string;
  group: string;
  waiting: RefObject<number>;
  signedIn: boolean;
  onLeave: () => void;
}) {
  const { t, lang } = useCopy();
  const fail = useFail();
  const client = useQueryClient();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const key = ['b', token, group];
  const us = members(bon, group);
  const ids = us.map((p) => p.id);
  const total = owed(bon, ids);
  const isOwner = us.some((p) => p.owner);
  // With everything paid for them, there is nothing left to do but say so.
  const isTreated = bon.claims.some((c) => c.treat && ids.includes(c.personId));

  // Show the tap at once, send taps in order, and trust the server's answer to the last one.
  const claim: OnClaim = (line, slot, personIds, on, free) => {
    void client.cancelQueries({ queryKey: key });
    client.setQueryData<BonView>(
      key,
      (b) =>
        b && {
          ...b,
          claims: [
            ...b.claims.filter(
              (c) => !(c.lineId === line.id && c.slot === slot && personIds.includes(c.personId)),
            ),
            ...(on
              ? personIds.map((personId) => ({
                  lineId: line.id,
                  slot,
                  personId,
                  treat: false,
                  extra: false,
                }))
              : []),
          ],
        },
    );
    waiting.current++;
    queue.current = queue.current.then(async () => {
      try {
        const b = await api<BonView>(`/api/b/${token}/${group}/claim`, 'POST', {
          lineId: line.id,
          slot,
          personIds,
          on,
          free,
        });
        if (waiting.current === 1) await putBon(client, key, b);
      } catch (e) {
        fail(e);
        void client.invalidateQueries({ queryKey: key });
      } finally {
        waiting.current--;
      }
    });
  };
  /** Changes something as the owner, after our own taps. Says whether it worked. */
  const asOwner = async (path: string, body: unknown) => {
    await queue.current;
    try {
      await api(`/api/bons/${bon.id}/${path}`, 'POST', body);
      return true;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      await client.invalidateQueries({ queryKey: key });
    }
  };
  const pay = async () => {
    setBusy(true);
    await queue.current;
    try {
      const fixed = await api<BonView>(`/api/b/${token}/${group}/pay`, 'POST', { cents: total });
      await putBon(client, key, fixed);
      scrollTo(0, 0);
    } catch (e) {
      // The sheet stays open, with the amount as it is now.
      fail(e);
      await client.invalidateQueries({ queryKey: key });
      setBusy(false);
    }
  };
  const left = bon.lines.filter((l) => !linePaid(bon, l));
  const isMine = (l: Line) => slotsOf(l).some((s) => hasSlot(bon, l, s, ids));
  const pieces = left.filter((l) => !l.table);
  // Lines that others have already fixed completely move out of the way.
  const taken = pieces.filter((l) => !isMine(l) && slotsOf(l).every((s) => slotLocked(bon, l, s)));
  const own = pieces.filter((l) => !taken.includes(l));
  const shared = left.filter((l) => l.table);
  /** Nothing of their own, while there was something to pick: easily overlooked. */
  const empty =
    !bon.lines.some((l) => !l.table && isMine(l)) && !bon.claims.some((c) => c.treat && isOwner);
  // Fixing your part also fixes what you share, so whoever is not done yet matters.
  const stillPicking = bon.people.filter(
    (x) => !ids.includes(x.id) && !x.owner && personState(bon, x) === 'picking',
  );
  return (
    <>
      <Paper>
        <header className="head">
          <h1>{bon.title}</h1>
          <p>{t.pick}</p>
        </header>
        <ul className="picks">
          <AnimatePresence initial={false}>
            {own.map((l) => (
              <PickLine key={l.id} bon={bon} line={l} us={us} onClaim={claim} />
            ))}
          </AnimatePresence>
        </ul>
        {shared.length > 0 && (
          <Section title={t.table}>
            <ul className="lines">
              {shared.map((l) => (
                <li key={l.id} className="line">
                  <span className="what">{l.name}</span>
                  <Cost mine={lineShare(bon, l, ids)} full={l.cents} />
                </li>
              ))}
            </ul>
          </Section>
        )}
        {taken.length > 0 && (
          <Section title={t.taken} quiet>
            <ul className="lines">
              {taken.map((l) => {
                const who = bon.people.filter((p) =>
                  slotsOf(l).some((s) => slotPeople(bon, l, s).includes(p)),
                );
                return (
                  <li key={l.id}>
                    <div className="line">
                      <span className="what">
                        {l.name}
                        <Treat bon={bon} line={l} ids={ids} />
                      </span>
                      <Avatars people={who} small />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
        {signedIn && isOwner && (
          <PayForOthers
            bon={bon}
            us={us}
            onTreat={(line, personIds, on) => asOwner('treat', { lineId: line.id, personIds, on })}
            onGive={(line, personId) => asOwner('give', { lineId: line.id, personId })}
            onTakeBack={(line, slot, personId) =>
              asOwner('claim', { lineId: line.id, slot, personIds: [personId], on: false })
            }
          />
        )}
      </Paper>
      <div className="bar">
        <button
          type="button"
          className="who"
          onClick={onLeave}
          aria-label={`${names(us, lang)}. ${t.changePeople}`}
        >
          <Avatars people={us} />
        </button>
        <div className="bar-sum">
          <span>{us.length > 1 ? t.yours : t.you}</span>
          <Amount cents={total} currency={bon.currency} />
        </div>
        <button
          type="button"
          className="primary"
          disabled={total <= 0 && !isOwner && !isTreated}
          onClick={() => setSure(true)}
        >
          {isOwner || total <= 0 ? t.ready : t.pay}
          <ArrowRight size={20} />
        </button>
      </div>
      {sure && (
        <Sheet title={empty ? t.nothingPicked : names(us, lang)} onClose={() => setSure(false)}>
          <ItemList bon={bon} ids={ids} />
          <div className="line sum big">
            <span>{t.total}</span>
            <Amount cents={total} currency={bon.currency} />
          </div>
          {!empty && stillPicking.length > 0 && (
            <p className="wait">
              {t.stillPicking(
                stillPicking.length > 3
                  ? t.nPeople(stillPicking.length)
                  : names(stillPicking, lang),
                stillPicking.length > 1,
              )}
            </p>
          )}
          <div className="row">
            {empty ? (
              <>
                <button type="button" className="plain" disabled={busy} onClick={pay}>
                  {t.correct}
                </button>
                <button type="button" className="primary grow" onClick={() => setSure(false)}>
                  {t.pickFirst}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="plain" onClick={() => setSure(false)}>
                  {t.back}
                </button>
                <button type="button" className="primary grow" disabled={busy} onClick={pay}>
                  <Check size={20} aria-hidden />
                  {t.correct}
                </button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
