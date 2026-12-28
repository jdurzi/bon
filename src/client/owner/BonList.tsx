import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import type { BonSummary } from '../../shared/api';
import { api } from '../api';
import { useCopy } from '../i18n';
import { formatCents, money } from '../money';
import { go } from '../route';
import { LoadError, Paper, Rule } from '../ui';
import { InstallHint } from './InstallHint';

export function BonList() {
  const { t, lang } = useCopy();
  const q = useQuery({ queryKey: ['bons'], queryFn: () => api<BonSummary[]>('/api/bons') });
  if (!q.data) return q.error && <LoadError error={q.error} onRetry={() => q.refetch()} />;
  const several = new Set(q.data.map((b) => b.currency)).size > 1;
  return (
    <>
      <Paper>
        <header className="head">
          <h1>{t.bons}</h1>
        </header>
        <Rule />
        {!q.data.length && (
          <>
            <p className="lead">{t.none}</p>
            <p className="hint">{t.noneYet}</p>
          </>
        )}
        <ul className="lines">
          {q.data.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                className="line tap"
                onClick={() => go(b.open ? `/${b.id}` : `/${b.id}/edit`)}
              >
                <span className="what">
                  {b.title}
                  <small>
                    {new Date(b.createdAt).toLocaleDateString(lang, {
                      day: 'numeric',
                      month: 'short',
                    })}{' '}
                    ·{' '}
                    {!b.open
                      ? t.draft
                      : b.finished
                        ? t.paid
                        : `${b.paid}/${b.people} ${t.paid.toLowerCase()}`}
                  </small>
                </span>
                <span className="cost num">
                  {several ? money(b.totalCents, b.currency) : formatCents(b.totalCents)}
                </span>
                <ChevronRight size={18} className="faint" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </Paper>
      {q.data.length > 0 && <InstallHint />}
      <div className="bar">
        <button type="button" className="primary wide" onClick={() => go('/new')}>
          <Plus size={20} />
          {t.newBon}
        </button>
      </div>
    </>
  );
}
