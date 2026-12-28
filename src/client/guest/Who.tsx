import { ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import type { BonView } from '../../shared/api';
import { hasPicks, members, owed, type Person, personState } from '../../shared/split';
import { ApiError, api } from '../api';
import { useCopy } from '../i18n';
import { useFail } from '../toasts';
import { Avatar, ink, Paper, Rule } from '../ui';

export function Who({
  bon,
  token,
  owner,
  onDone,
}: {
  bon: BonView;
  token: string;
  /** The owner, on their own phone: chosen already, as they nearly always come for themselves. */
  owner?: Person;
  onDone: (g: string) => void;
}) {
  const { t } = useCopy();
  const fail = useFail();
  const [chosen, setOn] = useState<string[] | null>(null);
  const on = chosen ?? (owner ? [owner.id] : []);
  const [busy, setBusy] = useState(false);
  const toggle = (p: Person) => {
    const partners = p.groupId ? members(bon, p.groupId).map((x) => x.id) : [p.id];
    setOn(on.includes(p.id) ? on.filter((x) => x !== p.id) : [...new Set([...on, ...partners])]);
  };
  const next = async () => {
    setBusy(true);
    try {
      const withOwner = on.length > 1 && bon.people.some((p) => p.owner && on.includes(p.id));
      const path = withOwner ? `/api/bons/${bon.id}/join` : `/api/b/${token}/join`;
      const { groupId } = await api<{ groupId: string }>(path, 'POST', { personIds: on });
      // Nothing to pick means straight to paying.
      if (!hasPicks(bon))
        await api(`/api/b/${token}/${groupId}/pay`, 'POST', { cents: owed(bon, on) });
      onDone(groupId);
    } catch (e) {
      const notOwner = e instanceof ApiError && ['auth', 'gone'].includes(e.code);
      fail(notOwner ? new ApiError('owner') : e);
      setBusy(false);
    }
  };
  return (
    <>
      <Paper>
        <header className="head">
          <h1>{bon.title}</h1>
        </header>
        <Rule />
        <h2 className="lead">{t.who}</h2>
        <p className="hint">{t.together}</p>
        <div
          className="names"
          data-long={bon.people.some((p) => p.name.split(/[\s-]/).some((w) => w.length > 11))}
        >
          {bon.people.map((p) => (
            <button
              type="button"
              key={p.id}
              className="name"
              style={ink(p.color)}
              aria-pressed={on.includes(p.id)}
              onClick={() => toggle(p)}
            >
              {on.includes(p.id) ? (
                <span className="avatar">
                  <Check size={20} strokeWidth={3} aria-hidden />
                </span>
              ) : (
                <Avatar p={p} />
              )}
              <span className="what">
                {p.name}
                {personState(bon, p) !== 'picking' && <small>{t.taken}</small>}
              </span>
            </button>
          ))}
        </div>
      </Paper>
      <div className="bar">
        <button type="button" className="primary wide" disabled={!on.length || busy} onClick={next}>
          {t.next}
          <ArrowRight size={20} />
        </button>
      </div>
    </>
  );
}
