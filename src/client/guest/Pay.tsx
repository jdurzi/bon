import { useQueryClient } from '@tanstack/react-query';
import { Clock, Copy, ExternalLink, Pencil, Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { BonView } from '../../shared/api';
import { fillsIn, payLink, serviceOf } from '../../shared/pay-link';
import { dueCents, hasPicks, members, slotCents, toppedUp, unclaimed } from '../../shared/split';
import { api } from '../api';
import { ItemList, PaidBefore } from '../BillLines';
import { putBon } from '../cache';
import { useCopy } from '../i18n';
import { currency, formatCents, money, pasteCents, symbol } from '../money';
import { storage } from '../storage';
import { useFail, useToast } from '../toasts';
import { Avatars, copyText, names, Paper, Rule, Stamp } from '../ui';
import { TopUp } from './TopUp';
import { TransferDetails } from './TransferDetails';

export function Pay({ bon, token, group }: { bon: BonView; token: string; group: string }) {
  const { t, lang } = useCopy();
  const toast = useToast();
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
  const service = serviceOf(bon.payUrl);
  const fills = fillsIn(bon.payUrl, currency);
  const text = `${names(us, lang)} - ${bon.title}`;
  // Back from the bank: the same page should not look as if nothing happened. Something added later is a new amount.
  const opened = `opened:${group}:${amount}`;
  const [went, setWent] = useState('');
  const beenThere = went === opened || storage.get(opened) !== null;
  const goPay = () => {
    if (!fills) copy();
    storage.set(opened, '1');
    setWent(opened);
  };
  const copy = () => {
    copyText(pasteCents(amount, service?.comma)).then(
      () => toast(t.copied),
      () => {},
    );
  };
  if (adding && g.state === 'paid')
    return <TopUp bon={bon} token={token} group={group} onClose={() => setAdding(false)} />;
  return (
    <Paper>
      <header className="head">
        <Avatars people={us} />
        <h1>{names(us, lang)}</h1>
      </header>
      <Rule />
      {g.state === 'pending' ? (
        <section className="due">
          <p className="lead">
            {beenThere ? t.afterPay(bon.ownerName) : fills || !bon.payUrl ? t.filled : t.fill}
          </p>
          <button
            type="button"
            className="amount"
            onClick={copy}
            aria-label={`${t.copy} ${money(amount)}`}
          >
            <span className="currency">{symbol}</span>
            <span className="num">{formatCents(amount)}</span>
            <Copy size={20} aria-hidden />
          </button>
          {bon.payUrl && (
            <a
              className={beenThere ? 'outline wide link' : 'primary wide'}
              href={payLink(bon.payUrl, amount, text, currency)}
              target="_blank"
              rel="noreferrer noopener"
              onClick={goPay}
            >
              {beenThere ? t.openAgain : fills ? t.toPay : t.copyAndOpen(service?.name)}
              <ExternalLink size={18} aria-hidden />
            </a>
          )}
          {bon.transfer && (
            <TransferDetails
              transfer={bon.transfer}
              cents={amount}
              text={text}
              folded={!!bon.payUrl}
            />
          )}
          {!beenThere && (
            <p className="status">
              <Clock size={16} aria-hidden />
              {t.waiting(bon.ownerName)}
            </p>
          )}
        </section>
      ) : (
        <section className="due">
          <Stamp>{t.paid}</Stamp>
          <p className="num settled">{money(amount)}</p>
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
