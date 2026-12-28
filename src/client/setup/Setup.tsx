import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { BonInput, BonView, Me } from '../../shared/api';
import type { Parsed } from '../../shared/parse-receipt';
import { isSingleUseLink, type PaymentMethod, supportsCurrency } from '../../shared/ways';
import { api } from '../api';
import { useShare } from '../owner/useShare';
import { back } from '../route';
import { useFail } from '../toasts';
import { AmountStep } from './AmountStep';
import { DeleteDraft } from './DeleteDraft';
import {
  addReading,
  check,
  type Draft,
  draftsFor,
  fromBon,
  isBlank,
  newLine,
  startDraft,
} from './draft';
import { LinesStep } from './LinesStep';
import { PeopleStep } from './PeopleStep';
import { SourceStep } from './SourceStep';
import { usePhotos } from './usePhotos';

/** It knows every phone number format, which most bills do not need. */
const PayStep = lazy(() => import('./PayStep').then((m) => ({ default: m.PayStep })));

/** Making or changing a bon: what it was, who joined and, the first time, where to pay. */
export function Setup({ me, bon }: { me: Me; bon?: BonView }) {
  const fail = useFail();
  const share = useShare();
  const client = useQueryClient();
  const drafts = useMemo(() => draftsFor(me.draftScope), [me.draftScope]);
  const [id, setId] = useState(bon?.id);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => {
    const fresh = startDraft(me, bon);
    const kept = bon?.open ? null : drafts.get(bon?.id);
    return { ...fresh, ...kept };
  });
  // The one it started in stays, so a choice can always be undone.
  const [currencies] = useState(() => [...new Set([...me.currencies, draft.currency])]);
  const update = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));
  const read = (r: Parsed) => setDraft((d) => addReading(d, r));
  const photos = usePhotos(me.photos, read, (e) => {
    fail(e);
    // A photo that cannot be read still leaves something to type in.
    setDraft((d) => (d.lines.length ? d : { ...d, lines: [newLine()] }));
  });

  /** Shared or deleted: nothing left to keep on this device. */
  const done = useRef(false);
  const shared = !!bon?.open;
  const started = !!draft.title.trim() || draft.lines.some((l) => !isBlank(l));
  useEffect(() => {
    if (shared || done.current) return;
    if (started) drafts.set(id, draft);
    else drafts.drop(id);
  }, [shared, id, draft, started, drafts]);

  const goTo = (n: number) => {
    setStep(n);
    scrollTo(0, 0);
  };
  const save = async (draft: Draft, publish: boolean) => {
    const checked = check(draft);
    setBusy(true);
    try {
      const body: BonInput = {
        title: draft.title.trim(),
        totalCents: checked.totalCents ?? checked.sum,
        currency: draft.currency,
        payUrl: draft.payUrl,
        publish,
        people: draft.people,
        lines: checked.lines,
      };
      const saved = await api<BonView>(
        id ? `/api/bons/${id}` : '/api/bons',
        id ? 'PUT' : 'POST',
        body,
      );
      drafts.drop(id);
      setId(saved.id);
      update(fromBon(saved)); // the server hands out the real ids
      client.setQueryData(['bon', saved.id], saved);
      void client.invalidateQueries({ queryKey: ['bons'] });
      void client.invalidateQueries({ queryKey: ['me'] });
      if (publish) {
        done.current = true;
        drafts.drop(saved.id);
        back(`/${saved.id}`);
        if (!shared) void share(saved);
      } else {
        goTo(step + 1);
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    try {
      if (id) await api(`/api/bons/${id}`, 'DELETE');
      done.current = true;
      drafts.drop(id);
      await client.invalidateQueries({ queryKey: ['bons'] });
      back('/');
    } catch (e) {
      fail(e);
    }
  };

  /** Ask only when no saved payment method supports the bill currency. */
  const asks =
    !shared && !draft.payUrl && !me.ways.some((way) => supportsCurrency(way, draft.currency));
  const steps = asks || step === 2 ? 3 : 2;
  if (step === 0 && !draft.lines.length)
    return (
      <SourceStep
        steps={steps}
        photos={photos}
        canRead={me.photos}
        onRead={read}
        onType={() => update({ lines: [newLine()], typed: true })}
        onAmount={() => update({ lines: [newLine()], simple: true })}
      />
    );
  const checked = check(draft);
  const next = (change: Partial<Draft> = {}) => {
    const changed = { ...draft, ...change };
    update(change);
    const last = step === steps - 1;
    // Guests are looking at a shared bon, so it only changes at the very end.
    if (shared && !last) goTo(step + 1);
    else void save(changed, last);
  };
  /** A link for one bill goes with that bill; anything else Bon remembers. */
  const pay = async (way: PaymentMethod | null) => {
    try {
      if (way && !isSingleUseLink(way))
        client.setQueryData(['me'], await api<Me>('/api/me', 'PUT', { ways: [...me.ways, way] }));
      await save({ ...draft, payUrl: way && isSingleUseLink(way) ? way.value : '' }, true);
    } catch (e) {
      fail(e);
    }
  };
  const props = {
    draft,
    checked,
    update,
    currencies: [...new Set([...currencies, draft.currency])],
    onCurrency: (currency: string) => update({ currency, payUrl: '' }),
    steps,
    busy,
    onNext: next,
    footer: !shared && started && <DeleteDraft onDelete={remove} />,
  };
  if (step === 0)
    return draft.simple ? (
      <AmountStep {...props} />
    ) : (
      <LinesStep {...props} photos={photos} canRead={me.photos} />
    );
  if (step === 1) return <PeopleStep {...props} me={me} shared={shared} onBack={() => goTo(0)} />;
  return (
    <Suspense>
      <PayStep {...props} onBack={() => goTo(1)} onPay={pay} />
    </Suspense>
  );
}
