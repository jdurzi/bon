import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Settings as Gear, X } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { BonView, Me } from '../../shared/api';
import { ApiError, api } from '../api';
import { POLL } from '../cache';
import { useCopy } from '../i18n';
import { go } from '../route';
import { Setup } from '../setup/Setup';
import { storage } from '../storage';
import { LangButton, LoadError } from '../ui';
import { BonList } from './BonList';
import { Manage } from './Manage';
import { SignIn } from './SignIn';

/** It knows every phone number format, which nobody needs until they open it. */
const SettingsSheet = lazy(() =>
  import('./SettingsSheet').then((m) => ({ default: m.SettingsSheet })),
);

export function OwnerPage({ path }: { path: string }) {
  const { t } = useCopy();
  const [settings, setSettings] = useState(false);
  const me = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const who = await api<Me>('/api/me');
      storage.set('owner', '1'); // so guests' phones never ask the server who they are
      return who;
    },
    retry: false,
    staleTime: 60_000,
  });
  const client = useQueryClient();
  if (me.error instanceof ApiError && me.error.code === 'auth') return <SignIn />;
  if (!me.data)
    return (
      <div className="table" aria-busy={!me.error}>
        {me.error && <LoadError error={me.error} onRetry={() => me.refetch()} />}
      </div>
    );
  const [, id, sub] = path.split('/');
  const setup = id === 'new' || sub === 'edit';
  const close = () => {
    const shared = sub === 'edit' && client.getQueryData<BonView>(['bon', id])?.open;
    go(shared ? `/${id}` : '/');
  };
  return (
    <div className="table">
      <div className="top">
        {id && (
          <button
            type="button"
            className="icon-btn on-table start"
            aria-label={setup ? t.close : t.back}
            onClick={close}
          >
            {setup ? <X size={22} /> : <ChevronLeft size={22} />}
          </button>
        )}
        <LangButton />
        {!id && (
          <button
            type="button"
            className="icon-btn on-table"
            aria-label={t.settings}
            title={t.settings}
            onClick={() => setSettings(true)}
          >
            <Gear size={20} />
          </button>
        )}
      </div>
      <Suspense>
        {settings && <SettingsSheet me={me.data} onClose={() => setSettings(false)} />}
      </Suspense>
      {!id ? (
        <BonList />
      ) : id === 'new' ? (
        <Setup key={me.data.draftScope} me={me.data} />
      ) : (
        <BonPage key={id} id={id} edit={sub === 'edit'} me={me.data} />
      )}
    </div>
  );
}

function BonPage({ id, edit, me }: { id: string; edit: boolean; me: Me }) {
  const q = useQuery({
    queryKey: ['bon', id],
    queryFn: () => api<BonView>(`/api/bons/${id}`),
    refetchInterval: edit ? false : POLL,
  });
  const gone = q.error instanceof ApiError && q.error.code === 'gone';
  if (q.error && (gone || !q.data))
    return <LoadError error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return null;
  return edit ? <Setup key={me.draftScope} me={me} bon={q.data} /> : <Manage bon={q.data} />;
}
