import { useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronDown, LogOut, Plus } from 'lucide-react';
import { useState } from 'react';
import type { BonView, Me } from '../../shared/api';
import { present } from '../../shared/way-formats';
import { currencyOf, isOnce, type Way } from '../../shared/ways';
import { api } from '../api';
import { putBon } from '../cache';
import { useCopy } from '../i18n';
import { go } from '../route';
import { Sheet } from '../Sheet';
import { startIn } from '../setup/draft';
import { storage } from '../storage';
import { useFail, useToast } from '../toasts';
import { Rule } from '../ui';
import { authClient } from './auth-client';
import { CurrencySearch } from './CurrencySearch';
import { stopNotices, useNotices } from './useNotices';
import { NOTHING, readTyped, WayField } from './WayField';

/** How the owner gets paid. Opened from a bill, it also has the link that is only for that one. */
export function SettingsSheet(props: { me: Me; bon?: BonView; onClose: () => void }) {
  const { me, bon, onClose } = props;
  const { t } = useCopy();
  const fail = useFail();
  const toast = useToast();
  const client = useQueryClient();
  const [show, setShow] = useState<'ways' | 'add' | 'currency'>('ways');
  const [open, setOpen] = useState('');
  const [typed, setTyped] = useState(NOTHING);
  const currency = bon?.currency ?? me.currencies[0]!;
  const { way, ready } = readTyped(typed, currency, !!bon);
  const misplaced = !!way && isOnce(way) && !bon;

  const attempt = async (change: () => Promise<unknown>) => {
    try {
      await change();
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };
  const saveWays = async (ways: Way[]) => {
    client.setQueryData(['me'], await api<Me>('/api/me', 'PUT', { ways }));
    void client.invalidateQueries({ queryKey: ['bon'] });
  };
  const saveOwnLink = async (payUrl: string) => {
    const changed = await api<BonView>(`/api/bons/${bon?.id}/pay-url`, 'PUT', { payUrl });
    await putBon(client, ['bon', changed.id], changed);
  };
  const add = async () => {
    if (!way) return;
    const save = () => (isOnce(way) ? saveOwnLink(way.value) : saveWays([...me.ways, way]));
    if (!(await attempt(save))) return;
    setTyped(NOTHING);
    setShow('ways');
  };
  const rows = [
    ...(bon?.payUrl
      ? [
          {
            way: present({ kind: 'link', value: bon.payUrl, name: '' }),
            note: t.onlyThisBon,
            remove: () => saveOwnLink(''),
            undo: () => saveOwnLink(bon.payUrl),
          },
        ]
      : []),
    ...me.ways.map((own) => ({
      way: present(own),
      note: me.currencies.length > 1 ? currencyOf(own) : undefined,
      remove: () => saveWays(me.ways.filter((x) => x !== own)),
      undo: () => saveWays(me.ways),
    })),
  ];
  const notices = useNotices(me.pushKey, me.draftScope);
  const signOut = async () => {
    await stopNotices(me.draftScope);
    await authClient.signOut();
    storage.dropOwner();
    location.reload();
  };

  if (show === 'currency')
    return (
      <Sheet title={t.otherCurrency} onClose={onClose}>
        <CurrencySearch
          onPick={(code) => {
            startIn(me, code);
            onClose();
            go('/new');
          }}
        />
      </Sheet>
    );
  if (show === 'add')
    return (
      <Sheet title={rows.length ? t.askAnotherWay : t.askWay} onClose={onClose}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && !misplaced) void add();
          }}
        >
          <WayField
            label={t.askWay}
            typed={typed}
            onChange={setTyped}
            currency={currency}
            forBill={!!bon}
          />
          {misplaced && <p className="note">{t.wayOnce}</p>}
          <div className="row">
            <button type="button" className="plain" onClick={() => setShow('ways')}>
              {t.cancel}
            </button>
            <button type="submit" className="primary grow" disabled={!ready || misplaced}>
              {t.save}
            </button>
          </div>
        </form>
      </Sheet>
    );
  return (
    <Sheet title={t.getPaid} onClose={onClose}>
      <ul className="lines ways">
        {rows.map(({ way, note, remove, undo }) => (
          <li key={way.kind + way.value}>
            <button
              type="button"
              className="line tap"
              aria-expanded={open === way.value}
              onClick={() => setOpen(open === way.value ? '' : way.value)}
            >
              <span className="what">
                {way.label}
                <small>
                  {[way.kind !== 'text' && way.shown, note].filter(Boolean).join(' · ')}
                </small>
              </span>
              <ChevronDown size={18} className="faint" aria-hidden />
            </button>
            {open === way.value && (
              <button
                type="button"
                className="quiet warn"
                onClick={async () => {
                  if (await attempt(remove))
                    toast(t.removed, { label: t.undo, run: () => void attempt(undo) });
                }}
              >
                {t.remove}
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="outline wide" onClick={() => setShow('add')}>
        <Plus size={18} aria-hidden />
        {t.add}
      </button>
      {!bon && (
        <button type="button" className="quiet alone" onClick={() => setShow('currency')}>
          {t.otherCurrency}
        </button>
      )}
      {!bon && notices && (
        <>
          <Rule />
          <label className="line notices">
            <Bell size={18} aria-hidden />
            <span className="what">{t.notices}</span>
            <input
              type="checkbox"
              role="switch"
              aria-checked={notices.on}
              checked={notices.on}
              onChange={notices.toggle}
            />
          </label>
        </>
      )}
      {!bon && me.canSignOut && (
        <>
          <Rule />
          <div className="after">
            <button type="button" className="plain" onClick={signOut}>
              <LogOut size={18} aria-hidden />
              {t.signOut}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
