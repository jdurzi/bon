import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import type { SignInInfo } from '../../shared/api';
import { SINGLE_OWNER } from '../../shared/single-owner';
import { ApiError, api } from '../api';
import { useCopy } from '../i18n';
import { useFail, useToast } from '../toasts';
import { LangButton, LoadError, Paper, Rule } from '../ui';
import { authClient } from './auth-client';

export function SignIn() {
  const { t } = useCopy();
  const info = useQuery({
    queryKey: ['sign-in'],
    queryFn: () => api<SignInInfo>('/api/sign-in'),
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (!info.data)
    return (
      <div className="table" aria-busy={!info.error}>
        {info.error && <LoadError error={info.error} onRetry={() => info.refetch()} />}
      </div>
    );
  return (
    <div className="table">
      <div className="top">
        <LangButton />
      </div>
      <Paper>
        <header className="head">
          <h1>Bon</h1>
        </header>
        <Rule />
        {new URLSearchParams(location.search).has('error') && (
          <p className="note warn" role="alert">
            {t.refused}
          </p>
        )}
        {info.data.method === 'oidc' && <ProviderButton {...info.data} />}
        {info.data.method === 'password' && <PasswordForm />}
      </Paper>
    </div>
  );
}

function ProviderButton({ provider, name }: { provider: string; name?: string }) {
  const { t } = useCopy();
  const fail = useFail();
  const signIn = async () => {
    try {
      const { data, error } = await authClient.signIn.social({
        provider,
        callbackURL: location.origin + location.pathname,
        errorCallbackURL: location.origin,
        disableRedirect: true,
      });
      if (error || !data?.url) throw error;
      location.assign(data.url);
    } catch (e) {
      fail(e);
    }
  };
  return (
    <button type="button" className="primary wide" onClick={signIn}>
      {name ? t.signInWith(name) : t.signIn}
    </button>
  );
}

function PasswordForm() {
  const { t } = useCopy();
  const fail = useFail();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await authClient.signIn.email({ email: SINGLE_OWNER, password });
      if (!error) return location.reload();
      if (error.status === 401) toast(t.wrongPassword);
      else fail(new ApiError(error.status === 429 ? 'rate' : 'server'));
    } catch {
      fail(new ApiError('offline'));
    }
    setBusy(false);
  };
  return (
    <form className="sign-in" onSubmit={signIn}>
      {/* For password managers; there is only one account. */}
      <input type="text" autoComplete="username" value={SINGLE_OWNER} readOnly hidden />
      <input
        className="field"
        type="password"
        autoComplete="current-password"
        aria-label={t.password}
        placeholder={t.password}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoFocus
      />
      <button type="submit" className="primary wide" disabled={!password || busy}>
        {t.signIn}
      </button>
    </form>
  );
}
