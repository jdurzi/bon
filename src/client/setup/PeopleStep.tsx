import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, Plus, Share, UsersRound, X } from 'lucide-react';
import { useState } from 'react';
import type { KnownNames, Me } from '../../shared/api';
import { part } from '../../shared/split';
import { api } from '../api';
import { useCopy } from '../i18n';
import { money } from '../money';
import { useToast } from '../toasts';
import { Avatar, Paper, Rule } from '../ui';
import { freeColor, sameName } from './draft';
import { Steps } from './Steps';
import type { StepProps } from './step';

export function PeopleStep(props: StepProps & { me: Me; shared: boolean; onBack: () => void }) {
  const { draft, checked, update, busy, onNext, footer, me } = props;
  const { t } = useCopy();
  const toast = useToast();
  const known = useQuery({ queryKey: ['names'], queryFn: () => api<KnownNames>('/api/names') });
  const [name, setName] = useState('');
  const { people } = draft;
  const owner = people.find((p) => p.owner);
  const others = people.filter((p) => !p.owner);
  const isTaken = (n: string) => sameName(n, me.name) || people.some((p) => sameName(p.name, n));
  const withPerson = (n: string) => [
    ...people,
    { id: crypto.randomUUID(), name: n, color: freeColor(people), owner: false },
  ];
  const typed = name.trim().slice(0, 30);
  const add = (n: string) => {
    if (!n) return;
    if (isTaken(n)) return toast(t.nameTaken);
    update({ people: withPerson(n) });
    setName('');
  };
  // A name that is typed but not added yet still counts.
  const next = () => {
    if (!typed) return onNext();
    if (isTaken(typed)) return toast(t.nameTaken);
    setName('');
    onNext({ people: withPerson(typed) });
  };
  const toggleOwner = () =>
    update({
      people: owner
        ? others
        : [
            { id: crypto.randomUUID(), name: me.name, color: freeColor(others), owner: true },
            ...others,
          ],
    });
  const lastGroup = (known.data?.last ?? []).filter((n) => !isTaken(n));
  const addLastGroup = () => {
    const list = [...people];
    for (const n of lastGroup)
      list.push({ id: crypto.randomUUID(), name: n, color: freeColor(list), owner: false });
    update({ people: list });
  };
  const suggestions = (known.data?.all ?? []).filter((n) => !isTaken(n));
  const each =
    draft.simple && checked.totalCents && people.length
      ? part(checked.totalCents, people.length, people.length - 1)
      : 0;
  return (
    <>
      <Paper>
        <header className="head">
          <Steps step={1} count={props.steps} />
          <h1>{t.people}</h1>
        </header>
        <Rule />
        <ul className="lines">
          <li className="line person">
            <Avatar p={owner ?? { name: me.name, color: 11 }} />
            <span className="what">{me.name}</span>
            <button
              type="button"
              className="chip"
              role="switch"
              aria-checked={!!owner}
              onClick={toggleOwner}
            >
              {owner && <Check size={16} strokeWidth={3} aria-hidden />}
              {t.meToo}
            </button>
          </li>
          {others.map((p) => (
            <li key={p.id} className="line person">
              <Avatar p={p} />
              <span className="what">{p.name}</span>
              <button
                type="button"
                className="icon-btn faint"
                aria-label={`${t.remove} ${p.name}`}
                onClick={() => update({ people: people.filter((x) => x.id !== p.id) })}
              >
                <X size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="add-person"
          onSubmit={(e) => {
            e.preventDefault();
            add(typed);
          }}
        >
          <input
            className="field"
            aria-label={t.name}
            placeholder={t.name}
            value={name}
            maxLength={30}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <button
            type="submit"
            className="primary"
            aria-label={t.add}
            disabled={!typed}
            onMouseDown={(e) => e.preventDefault()} // keeps the keyboard up for the next name
          >
            <Plus size={20} aria-hidden />
          </button>
        </form>
        {suggestions.length > 0 && (
          <div className="split">
            {!others.length && lastGroup.length > 1 && (
              <button type="button" className="chip" onClick={addLastGroup}>
                <UsersRound size={16} aria-hidden />
                {t.lastGroup}
              </button>
            )}
            {suggestions.map((n) => (
              <button type="button" key={n} className="chip" onClick={() => add(n)}>
                {n}
              </button>
            ))}
          </div>
        )}
        {each > 0 && others.length > 0 && (
          <p className="per-person">
            <span className="num">{money(each, draft.currency)}</span> {t.perPerson}
          </p>
        )}
        {footer}
      </Paper>
      <div className="bar">
        <button type="button" className="plain" onClick={props.onBack}>
          {t.back}
        </button>
        <button
          type="button"
          className="primary grow"
          disabled={(!others.length && !typed) || busy}
          onClick={next}
        >
          {props.steps > 2 ? (
            <>
              {t.next}
              <ArrowRight size={20} aria-hidden />
            </>
          ) : (
            <>
              {props.shared ? <Check size={20} aria-hidden /> : <Share size={20} aria-hidden />}
              {props.shared ? t.save : t.share}
            </>
          )}
        </button>
      </div>
    </>
  );
}
