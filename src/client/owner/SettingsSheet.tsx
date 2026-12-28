import { useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import type { Me } from '../../shared/api';
import { isIban, showIban } from '../../shared/iban';
import { isLink, tidyLink } from '../../shared/pay-link';
import { api } from '../api';
import { useCopy } from '../i18n';
import { storage } from '../storage';
import { useFail } from '../toasts';
import { LinkField, Rule, Sheet } from '../ui';
import { authClient } from './auth-client';

/** The link that is filled in on every new bon, and signing out. */
export function SettingsSheet({ me, onClose }: { me: Me; onClose: () => void }) {
  const { t } = useCopy();
  const fail = useFail();
  const client = useQueryClient();
  const [v, setV] = useState(me.payUrl);
  const [iban, setIban] = useState(showIban(me.iban));
  const [name, setName] = useState(me.accountName);
  const link = tidyLink(v);
  const wrong = iban.trim() !== '' && !isIban(iban);
  const problem = wrong ? t.badIban : iban.trim() && !name.trim() ? t.needName : '';
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      client.setQueryData(
        ['me'],
        await api<Me>('/api/me', 'PUT', { payUrl: link, iban, accountName: name }),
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
        <LinkField value={v} onChange={setV} hint={t.myLinkHint} />
        <h3>{t.transferTitle}</h3>
        <input
          className="field"
          aria-label={t.iban}
          placeholder={t.iban}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={wrong}
          value={iban}
          onChange={(e) => setIban(e.target.value)}
          onBlur={() => isIban(iban) && setIban(showIban(iban))}
        />
        <input
          className="field"
          aria-label={t.accountName}
          placeholder={t.accountName}
          autoComplete="name"
          maxLength={70}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <p className={problem ? 'note warn' : 'note'} role="status">
          {problem || t.transferHint}
        </p>
        <div className="row">
          <button type="button" className="plain" onClick={onClose}>
            {t.cancel}
          </button>
          <button
            type="submit"
            className="primary grow"
            disabled={(link !== '' && !isLink(link)) || problem !== ''}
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
