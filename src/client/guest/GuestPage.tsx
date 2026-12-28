import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BonView } from '../../shared/api';
import { hasPicks } from '../../shared/split';
import { ApiError, api } from '../api';
import { POLL } from '../cache';
import { useCopy } from '../i18n';
import { go } from '../route';
import { storage } from '../storage';
import { LangButton, LoadError } from '../ui';
import { Pay } from './Pay';
import { Pick } from './Pick';
import { Who } from './Who';

export function GuestPage({ token }: { token: string }) {
  const { t } = useCopy();
  const [group, setGroup] = useState(() => storage.get(token) ?? '');
  /** Taps the server has not answered yet. A poll in between would undo them on screen. */
  const waiting = useRef(0);
  const client = useQueryClient();
  const key = ['b', token, group];
  const q = useQuery({
    queryKey: key,
    queryFn: () => {
      const now = waiting.current && client.getQueryData<BonView>(key);
      return now || api<BonView>(`/api/b/${token}?group=${group}`);
    },
    refetchInterval: POLL,
    placeholderData: (old) => old,
  });
  const bonId = q.data?.id;
  const own = useQuery({
    queryKey: ['mine', bonId],
    queryFn: () => api<{ mine: boolean }>(`/api/mine/${bonId}`),
    enabled: storage.get('owner') === '1' && !!bonId,
    retry: false,
    staleTime: 60_000,
  });
  const mineToManage = !!own.data?.mine;
  const choose = (id: string) => {
    if (id) storage.set(token, id);
    else storage.drop(token);
    setGroup(id);
  };
  const title = q.data?.title;
  useEffect(() => {
    if (title) document.title = `${title} · Bon`;
  }, [title]);
  const gone = q.error instanceof ApiError && q.error.code === 'gone';
  if (q.error && (gone || !q.data))
    return (
      <div className="table">
        <div className="top">
          <LangButton />
        </div>
        <LoadError error={q.error} gone={t.goneGuest} onRetry={() => q.refetch()} />
      </div>
    );
  if (!q.data) return <div className="table" aria-busy />;
  const bon = q.data;
  const mine = bon.groups.find((g) => g.id === group);
  return (
    <div className="table">
      <div className="top">
        {(mineToManage || mine) && (
          <button
            type="button"
            className="icon-btn on-table start"
            aria-label={mineToManage ? t.back : t.changePeople}
            onClick={() => (mineToManage ? go(`/${bon.id}`) : choose(''))}
          >
            <ChevronLeft size={22} />
          </button>
        )}
        <LangButton />
      </div>
      {!mine || (mine.state === 'picking' && !hasPicks(bon)) ? (
        <Who
          key="who"
          bon={bon}
          token={token}
          owner={mineToManage ? bon.people.find((p) => p.owner) : undefined}
          onDone={choose}
        />
      ) : mine.state === 'picking' ? (
        <Pick
          key="pick"
          bon={bon}
          token={token}
          group={group}
          waiting={waiting}
          signedIn={mineToManage}
          onLeave={() => choose('')}
        />
      ) : (
        <Pay key={`${group}:${mine.revision}`} bon={bon} token={token} group={group} />
      )}
    </div>
  );
}
