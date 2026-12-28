import { useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  Hand,
  Link as LinkIcon,
  Pencil,
  Share,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useState } from 'react';
import type { BonView } from '../../shared/api';
import {
  anyLocked,
  finished,
  type GroupState,
  hasPicks,
  type Line,
  slotCents,
  unclaimed,
  unclaimedCents,
} from '../../shared/split';
import { api } from '../api';
import { hadBy } from '../BillLines';
import { putBon } from '../cache';
import { useCopy } from '../i18n';
import { formatCents } from '../money';
import { go } from '../route';
import { useFail, useToast } from '../toasts';
import { Avatars, DeleteSheet, names, Paper, Rule, Section, Stamp } from '../ui';
import { AssignSheet } from './AssignSheet';
import { LinkSheet } from './LinkSheet';
import { PersonSheet } from './PersonSheet';
import { type Payer, payers } from './payers';
import { TitleSheet } from './TitleSheet';
import { guestLink, useShare } from './useShare';

export function Manage({ bon }: { bon: BonView }) {
  const { t, lang } = useCopy();
  const toast = useToast();
  const fail = useFail();
  const client = useQueryClient();
  const [assign, setAssign] = useState<Line | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const stopAssigning = useCallback(() => setAssign(null), []);
  const post = async (path: string, body?: unknown, method = 'POST') => {
    try {
      const changed = await api<BonView>(`/api/bons/${bon.id}/${path}`, method, body);
      await putBon(client, ['bon', bon.id], changed);
      return true;
    } catch (e) {
      fail(e);
      void client.invalidateQueries({ queryKey: ['bon', bon.id] });
      return false;
    }
  };
  const share = useShare();
  const remove = async () => {
    try {
      await api(`/api/bons/${bon.id}`, 'DELETE');
      await client.invalidateQueries({ queryKey: ['bons'] });
      go('/', true);
    } catch (e) {
      fail(e);
    }
  };
  const open = unclaimed(bon);
  const rows = payers(bon);
  const done = finished(bon);
  const mine = bon.people.find((p) => p.owner);
  const received = rows.reduce((n, r) => n + r.received, 0);
  const shown = rows.find((r) => r.people.some((p) => p.id === chosen));
  const move = async (r: Payer, state: GroupState) => {
    if (!(await post(`groups/${r.groupId}/state`, { state, cents: r.cents }))) return;
    setChosen(null);
    if (state === 'paid')
      toast(`${names(r.people, lang)}: ${t.paid.toLowerCase()}`, {
        label: t.undo,
        run: () => void post(`groups/${r.groupId}/state`, { state: 'pending' }),
      });
  };
  const ids = (r: Payer) => r.people.map((p) => p.id);
  const group = (state: GroupState, title: string) => {
    // Once everything is settled, someone who had nothing is not waiting for anything.
    const some = rows.filter((r) => r.state === state && !(done && state === 'picking'));
    return (
      some.length > 0 && (
        <Section title={title} quiet={state === 'paid'}>
          <ul className="lines">
            <AnimatePresence initial={false}>
              {some.map((r) => (
                <motion.li layout="position" key={r.key}>
                  <button
                    type="button"
                    className="line tap"
                    onClick={() => setChosen(r.people[0]!.id)}
                  >
                    <Avatars people={r.people} />
                    <span className="what">
                      {names(r.people, lang)}
                      {state === 'picking' && hasPicks(bon) && !hadBy(bon, ids(r)).length && (
                        <small>{t.nothingYet}</small>
                      )}
                    </span>
                    <span className="cost num">{formatCents(r.cents)}</span>
                    <ChevronRight size={18} className="faint" aria-hidden />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </Section>
      )
    );
  };
  return (
    <>
      <Paper>
        <header className="head">
          <h1>{bon.title}</h1>
          {done ? (
            <Stamp>{t.finished}</Stamp>
          ) : (
            <div className="received">
              <div className="track" aria-hidden>
                <i style={{ width: `${Math.min(100, (100 * received) / bon.totalCents)}%` }} />
              </div>
              <p>
                <span>{t.paid}</span>
                <span className="num">
                  <b>{formatCents(received)}</b> {t.of(formatCents(bon.totalCents))}
                </span>
              </p>
            </div>
          )}
        </header>
        {group('pending', t.pending)}
        {group('picking', hasPicks(bon) ? t.choosing : t.toPayStill)}
        {open.length > 0 && (
          <Section title={t.open} aside={formatCents(unclaimedCents(bon))}>
            <ul className="lines">
              {bon.lines
                .map(
                  (line) =>
                    [line, open.filter((o) => o.line.id === line.id).map((o) => o.slot)] as const,
                )
                .filter(([, free]) => free.length)
                .map(([line, free]) => (
                  <li key={line.id}>
                    <button type="button" className="line tap" onClick={() => setAssign(line)}>
                      <span className="what">
                        {free.length > 1 && <span className="num">{free.length}× </span>}
                        {line.name}
                      </span>
                      <span className="cost num">
                        {formatCents(free.reduce((n, s) => n + slotCents(line, s), 0))}
                      </span>
                      <UserPlus size={18} className="faint" aria-hidden />
                    </button>
                  </li>
                ))}
            </ul>
          </Section>
        )}
        {group('paid', t.paid)}
        <Rule />
        <ul className="lines menu">
          <li>
            <button type="button" className="line tap" onClick={() => setLinkOpen(true)}>
              <LinkIcon size={18} aria-hidden />
              <span className="what">{t.link}</span>
              <ChevronRight size={18} className="faint" aria-hidden />
            </button>
          </li>
          <li>
            <button
              type="button"
              className="line tap"
              onClick={() => (anyLocked(bon) ? setRenaming(true) : go(`/${bon.id}/edit`))}
            >
              <Pencil size={18} aria-hidden />
              <span className="what">{t.edit}</span>
              <ChevronRight size={18} className="faint" aria-hidden />
            </button>
          </li>
          <li>
            <button type="button" className="line tap warn" onClick={() => setDeleting(true)}>
              <Trash2 size={18} aria-hidden />
              <span className="what">{t.del}</span>
            </button>
          </li>
        </ul>
      </Paper>
      {!done && (
        <div className="bar">
          {mine && hasPicks(bon) && (
            <a className="plain" href={guestLink(bon)}>
              <Hand size={18} />
              {t.myItems}
            </a>
          )}
          <button
            type="button"
            className={`primary grow${rows.some((r) => r.state === 'pending') ? ' calm' : ''}`}
            onClick={() => share(bon)}
          >
            <Share size={20} />
            {t.share}
          </button>
        </div>
      )}
      {shown && (
        <PersonSheet
          bon={bon}
          payer={shown}
          onClose={() => setChosen(null)}
          onMove={(state) => move(shown, state)}
          onTreat={(line, personIds, on) => post('treat', { lineId: line.id, personIds, on })}
          onRemind={(message) => share(bon, message)}
        />
      )}
      {assign && (
        <AssignSheet
          bon={bon}
          line={assign}
          onClose={stopAssigning}
          onSave={(personIds) => post('assign', { lineId: assign.id, personIds })}
        />
      )}
      {linkOpen && (
        <LinkSheet
          value={bon.payUrl}
          currency={bon.currency}
          optional={!!bon.transfer}
          onClose={() => setLinkOpen(false)}
          onSave={async (payUrl) => {
            if (!(await post('pay-url', { payUrl }, 'PUT'))) return;
            setLinkOpen(false);
            void client.invalidateQueries({ queryKey: ['me'] });
          }}
        />
      )}
      {renaming && (
        <TitleSheet
          title={bon.title}
          why={hasPicks(bon) ? t.editLocked : t.editPaid}
          onClose={() => setRenaming(false)}
          onSave={async (title) => {
            if (await post('title', { title }, 'PUT')) setRenaming(false);
          }}
        />
      )}
      {deleting && <DeleteSheet onClose={() => setDeleting(false)} onDelete={remove} />}
    </>
  );
}
