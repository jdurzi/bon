import { useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import type { Me } from '../../shared/api';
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
  const link = tidyLink(v);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      client.setQueryData(['me'], await api<Me>('/api/me', 'PUT', { payUrl: link }));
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
        <div className="row">
          <button type="button" className="plain" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="primary grow" disabled={link !== '' && !isLink(link)}>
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
