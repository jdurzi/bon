import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Pencil, Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { BonView } from '../../shared/api';
import { dueCents, hasPicks, members, slotCents, toppedUp, unclaimed } from '../../shared/split';
import type { PresentedPaymentMethod } from '../../shared/ways';
import { api } from '../api';
import { ItemList, PaidBefore } from '../BillLines';
import { putBon } from '../cache';
import { useCopied } from '../copy';
import { useCopy } from '../i18n';
import { formatCents, money, pasteCents, symbolOf } from '../money';
import { storage } from '../storage';
import { useFail } from '../toasts';
import { Avatars, names, Paper, Rule, Stamp } from '../ui';
import { TopUp } from './TopUp';
import { WayButton } from './WayButton';

export function Pay({ bon, token, group }: { bon: BonView; token: string; group: string }) {
  const { t, lang } = useCopy();
  const fail = useFail();
  const client = useQueryClient();
  const g = bon.groups.find((x) => x.id === group)!;
  const us = members(bon, group);
  const isOwner = us.some((p) => p.owner);
  const extra = toppedUp(bon, group);
  const amount = g.state === 'pending' ? dueCents(g) : (g.amountCents ?? 0);
  const [adding, setAdding] = useState(false);
  const canAdd =
    g.state === 'paid' && !isOwner && unclaimed(bon).some((u) => slotCents(u.line, u.slot) > 0);
  const reopen = async () => {
    try {
      const bon = await api<BonView>(`/api/b/${token}/${group}/reopen`, 'POST');
      await putBon(client, ['b', token, group], bon);
    } catch (e) {
      fail(e);
    }
  };
  const { currency } = bon;
  const [first, ...others] = bon.ways;
  const [more, setMore] = useState(false);
  const text = `${names(us, lang)} - ${bon.title}`;
  // Back from the bank: the same page should not look as if nothing happened. Something added later is a new amount.
  const opened = `opened:${group}:v${g.revision}`;
  const [went, setWent] = useState('');
  const beenThere = went === opened || storage.get(opened) !== null;
  const [copied, copyThis] = useCopied(2500);
  const copy = (comma?: boolean) => copyThis(pasteCents(amount, comma));
  const goPay = () => {
    // The phone is about to show another app, so this has to be on its way at once.
    navigator.sendBeacon(`/api/b/${token}/${group}/went-to-pay?revision=${g.revision}`);
    storage.set(opened, '1');
    setWent(opened);
  };
  const [telling, setTelling] = useState(false);
  const sayPaid = async () => {
    setTelling(true);
    try {
      const told = await api<BonView>(
        `/api/b/${token}/${group}/said-paid?revision=${g.revision}`,
        'POST',
      );
      await putBon(client, ['b', token, group], told);
    } catch (e) {
      fail(e);
    }
    setTelling(false);
  };
  const button = (way: PresentedPaymentMethod, main: boolean) => (
    <WayButton
      key={way.kind + way.value}
      way={way}
      cents={amount}
      currency={currency}
      text={text}
      main={main}
      onOpen={(filled) => {
        if (filled) goPay();
        else
          void copy(way.comma).then((ok) => {
            if (ok) goPay();
          });
      }}
      onCopy={goPay}
    />
  );
  if (adding && g.state === 'paid')
    return <TopUp bon={bon} token={token} group={group} onClose={() => setAdding(false)} />;
  return (
    <Paper>
      <header className="head">
        <Avatars people={us} />
        <h1>{names(us, lang)}</h1>
        <p>
          {bon.title} · {currency}
        </p>
      </header>
      <Rule />
      {g.state === 'pending' ? (
        <section className="due">
          <p className="lead">{t.youPay(bon.ownerName)}</p>
          <button
            type="button"
            className="amount"
            onClick={async () => {
              if ((await copy(first?.comma)) && !first) goPay();
            }}
            aria-label={`${t.copy} ${money(amount, currency)}`}
          >
            <span className="currency">{symbolOf(currency)}</span>
            <span className="num">{formatCents(amount)}</span>
            {copied ? <Check size={22} aria-hidden /> : <Copy size={20} aria-hidden />}
          </button>
          <p className="sr" role="status">
            {copied && t.copied}
          </p>
          <div className="pay-ways">
            {first && button(first, !beenThere)}
            {more && others.map((way) => button(way, false))}
            {!more && others.length > 0 && (
              <button type="button" className="quiet alone" onClick={() => setMore(true)}>
                {t.otherWays}
              </button>
            )}
          </div>
          {beenThere && !g.saidPaid && (
            <button
              type="button"
              className="primary wide said"
              disabled={telling}
              onClick={sayPaid}
            >
              <Check size={20} strokeWidth={2.5} aria-hidden />
              {t.iPaid}
            </button>
          )}
          <p className="status" role="status" data-told={g.saidPaid}>
            {g.saidPaid && <Check size={18} strokeWidth={3} aria-hidden />}
            {g.saidPaid ? t.toldOwner(bon.ownerName) : t.waiting(bon.ownerName)}
          </p>
        </section>
      ) : (
        <section className="due">
          <Stamp>{t.paid}</Stamp>
          <p className="num settled">{money(amount, currency)}</p>
        </section>
      )}
      <Rule />
      <ItemList bon={bon} ids={us.map((p) => p.id)} />
      {g.state === 'pending' && extra && <PaidBefore cents={g.paidCents} />}
      {canAdd && (
        <div className="after">
          <button
            type="button"
            className="plain"
            onClick={() => {
              setAdding(true);
              scrollTo(0, 0);
            }}
          >
            <Plus size={18} aria-hidden />
            {t.addMore}
          </button>
        </div>
      )}
      {(g.state === 'pending' || (isOwner && hasPicks(bon))) && (
        <div className="after">
          <button type="button" className="plain" onClick={reopen}>
            {g.state === 'pending' && extra ? (
              <>
                <X size={16} />
                {t.cancel}
              </>
            ) : (
              <>
                <Pencil size={16} />
                {t.change}
              </>
            )}
          </button>
        </div>
      )}
    </Paper>
  );
}
