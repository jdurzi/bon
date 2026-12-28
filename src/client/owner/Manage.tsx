import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Hand, Pencil, Share, Trash2, UserPlus, Wallet } from 'lucide-react';
import { type ReactNode, useCallback, useState } from 'react';
import type { BonView, Me } from '../../shared/api';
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
import { foldAway, useLeave } from '../motion';
import { back, go } from '../route';
import { useFail, useToast } from '../toasts';
import { Avatars, DeleteSheet, names, Paper, Rule, Section, Stamp } from '../ui';
import { AssignSheet } from './AssignSheet';
import { PersonSheet } from './PersonSheet';
import { type Payer, payers } from './payers';
import { SettingsSheet } from './settings';
import { TitleSheet } from './TitleSheet';
import { guestLink, useShare } from './useShare';

/** Folds away here and settles under the next heading when someone moves on. */
function Row({ children }: { children: ReactNode }) {
  const ref = useLeave<HTMLLIElement>(foldAway);
  return (
    <li ref={ref} className="payer">
      {children}
    </li>
  );
}

export function Manage({ bon, me }: { bon: BonView; me: Me }) {
  const { t, lang } = useCopy();
  const toast = useToast();
  const fail = useFail();
  const client = useQueryClient();
  const [assign, setAssign] = useState<Line | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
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
      back('/');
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
            {some.map((r) => (
              <Row key={r.key}>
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
                    {state === 'pending' && r.saidPaid && (
                      <small>{t.saysPaid(r.people.length > 1)}</small>
                    )}
                  </span>
                  <span className="cost num">{formatCents(r.cents)}</span>
                  <ChevronRight size={18} className="faint" aria-hidden />
                </button>
              </Row>
            ))}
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
                <i style={{ scale: `${Math.min(1, received / bon.totalCents)} 1` }} />
              </div>
              <p>
                <span>{t.paid}</span>
                <span>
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
            <button type="button" className="line tap" onClick={() => setPaying(true)}>
              <Wallet size={18} aria-hidden />
              <span className="what">{t.getPaid}</span>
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
      {paying && <SettingsSheet me={me} bon={bon} onClose={() => setPaying(false)} />}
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
