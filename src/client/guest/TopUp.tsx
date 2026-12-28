import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ChevronLeft } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import type { BonView } from '../../shared/api';
import { members, owed, slotCents, unclaimed } from '../../shared/split';
import { api } from '../api';
import { putBon } from '../cache';
import { useCopy } from '../i18n';
import { useFail } from '../toasts';
import { Amount, Paper } from '../ui';
import { type OnClaim, PickLine } from './PickLine';

/** Something forgotten after paying: only what nobody has yet, and only that is still to pay. */
export function TopUp({
  bon,
  token,
  group,
  onClose,
}: {
  bon: BonView;
  token: string;
  group: string;
  onClose: () => void;
}) {
  const { t } = useCopy();
  const fail = useFail();
  const client = useQueryClient();
  const [picks, setPicks] = useState<{ lineId: string; slot: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const us = members(bon, group);
  const free = bon.lines
    .map((line) => ({
      line,
      slots: unclaimed(bon)
        .filter((u) => u.line.id === line.id && slotCents(u.line, u.slot) > 0)
        .map((u) => u.slot),
    }))
    .filter((f) => f.slots.length);
  const at = (lineId: string, slot: number) =>
    free.find((f) => f.line.id === lineId)?.slots.indexOf(slot) ?? -1;
  const chosen = picks.filter((p) => at(p.lineId, p.slot) >= 0);
  // The free pieces as a small bon of their own, so picking works as it did before.
  const small: BonView = {
    ...bon,
    lines: free.map(({ line, slots }) => ({
      ...line,
      qty: slots.length,
      cents: slots.reduce((n, s) => n + slotCents(line, s), 0),
    })),
    groups: bon.groups.map((g) => (g.id === group ? { ...g, state: 'picking' } : g)),
    claims: chosen.flatMap((p) =>
      us.map((u) => ({
        lineId: p.lineId,
        slot: at(p.lineId, p.slot),
        personId: u.id,
        treat: false,
        extra: true,
      })),
    ),
  };
  const claim: OnClaim = (line, index, _ids, on) => {
    const slot = free.find((f) => f.line.id === line.id)!.slots[index]!;
    setPicks([
      ...chosen.filter((p) => !(p.lineId === line.id && p.slot === slot)),
      ...(on ? [{ lineId: line.id, slot }] : []),
    ]);
  };
  const pay = async () => {
    setBusy(true);
    try {
      const bon = await api<BonView>(`/api/b/${token}/${group}/top-up`, 'POST', { picks: chosen });
      await putBon(client, ['b', token, group], bon);
      scrollTo(0, 0);
      onClose();
    } catch (e) {
      fail(e);
      setBusy(false);
      void client.invalidateQueries({ queryKey: ['b', token, group] });
    }
  };
  return (
    <>
      <Paper>
        <header className="head">
          <h1>{bon.title}</h1>
          <p>{t.pickMore}</p>
        </header>
        <ul className="picks">
          <AnimatePresence initial={false}>
            {small.lines.map((l) => (
              <PickLine key={l.id} bon={small} line={l} us={us} onClaim={claim} />
            ))}
          </AnimatePresence>
        </ul>
      </Paper>
      <div className="bar">
        <button type="button" className="icon-btn on-table" aria-label={t.back} onClick={onClose}>
          <ChevronLeft size={22} />
        </button>
        <div className="bar-sum">
          <span>{t.extra}</span>
          <Amount
            currency={bon.currency}
            cents={owed(
              small,
              us.map((p) => p.id),
            )}
          />
        </div>
        <button type="button" className="primary" disabled={!chosen.length || busy} onClick={pay}>
          {t.pay}
          <ArrowRight size={20} />
        </button>
      </div>
    </>
  );
}
