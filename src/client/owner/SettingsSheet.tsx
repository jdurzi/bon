import { useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { formats } from '../../shared/account-formats';
import { type Account, type AccountKind, type Accounts, kindFor } from '../../shared/accounts';
import type { Me } from '../../shared/api';
import { isLink, tidyLink } from '../../shared/pay-link';
import { api } from '../api';
import { useCopy } from '../i18n';
import { currencies } from '../money';
import { storage } from '../storage';
import { useFail } from '../toasts';
import { LinkField, Rule, Sheet } from '../ui';
import { AccountFields, problemWith } from './AccountFields';
import { authClient } from './auth-client';

const kinds = [...new Set(currencies.map(kindFor))];

const asTyped = (kind: AccountKind, account?: Account): Account =>
  account
    ? { ...account, value: formats[kind].present(account.value).shown }
    : { value: '', name: '' };

/** How the owner is paid on every new bon, and signing out. */
export function SettingsSheet({ me, onClose }: { me: Me; onClose: () => void }) {
  const { t } = useCopy();
  const fail = useFail();
  const client = useQueryClient();
  const [v, setV] = useState(me.payUrl);
  const [typed, setTyped] = useState(() => kinds.map((k) => asTyped(k, me.accounts[k])));
  const link = tidyLink(v);
  const problem = kinds.some((kind, i) => problemWith(kind, typed[i]!));
  /** Accounts of a currency that is no longer in the settings stay as they were. */
  const accounts = (): Accounts => {
    const changed = kinds.map((kind, i) => [kind, typed[i]!.value.trim() ? typed[i] : undefined]);
    return { ...me.accounts, ...Object.fromEntries(changed) };
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      client.setQueryData(
        ['me'],
        await api<Me>('/api/me', 'PUT', { payUrl: link, accounts: accounts() }),
      );
      onClose();
    } catch (err) {
      fail(err);
    }
  };
  const signOut = async () => {
    await authClient.signOut();
    storage.dropOwner();
    location.reload();
  };
  return (
    <Sheet title={t.settings} onClose={onClose}>
      <form onSubmit={save}>
        <h3>{t.myLink}</h3>
        <LinkField value={v} currencies={currencies} onChange={setV} />
        {kinds.map((kind, i) => (
          <AccountFields
            key={kind}
            kind={kind}
            account={typed[i]!}
            onChange={(account) => setTyped(typed.with(i, account))}
          />
        ))}
        <p className="note">{t.transferHint}</p>
        <div className="row">
          <button type="button" className="plain" onClick={onClose}>
            {t.cancel}
          </button>
          <button
            type="submit"
            className="primary grow"
            disabled={(link !== '' && !isLink(link)) || problem}
          >
            {t.save}
          </button>
        </div>
      </form>
      {me.canSignOut && (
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
