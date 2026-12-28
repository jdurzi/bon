import { Bell, LogOut, Plus } from 'lucide-react';
import { useState } from 'react';
import type { BonView, Me } from '../../shared/api';
import { isSingleUseLink } from '../../shared/ways';
import { useCopy } from '../i18n';
import { go } from '../route';
import { Sheet } from '../Sheet';
import { startIn } from '../setup/draft';
import { storage } from '../storage';
import { Rule } from '../ui';
import { authClient } from './auth-client';
import { CurrencySearch } from './CurrencySearch';
import { PaymentMethods } from './PaymentMethods';
import { stopNotices, useNotices } from './useNotices';
import { usePaymentMethods } from './usePaymentMethods';
import { usePaymentField, WayField } from './WayField';

/** How the owner gets paid. Opened from a bill, it also has the link that is only for that one. */
export function SettingsSheet(props: { me: Me; bon?: BonView; onClose: () => void }) {
  const { me, bon, onClose } = props;
  const { t } = useCopy();
  const [show, setShow] = useState<'ways' | 'add' | 'currency'>('ways');
  const currency = bon?.currency ?? me.currencies[0]!;
  const { field, clear, way, ready } = usePaymentField(currency, !!bon);
  const misplaced = !!way && isSingleUseLink(way) && !bon;

  const { rows, addMethod, removeMethod } = usePaymentMethods(me, bon);
  const add = async () => {
    if (!way || !(await addMethod(way))) return;
    clear();
    setShow('ways');
  };
  const notices = useNotices(me.pushKey, me.draftScope);
  const signOut = async () => {
    await stopNotices(me.draftScope);
    await authClient.signOut();
    storage.dropOwner();
    location.reload();
  };

  if (show === 'currency')
    return (
      <Sheet title={t.otherCurrency} onClose={onClose}>
        <CurrencySearch
          onPick={(code) => {
            startIn(me, code);
            onClose();
            go('/new');
          }}
        />
      </Sheet>
    );
  if (show === 'add')
    return (
      <Sheet title={rows.length ? t.askAnotherWay : t.askWay} onClose={onClose}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && !misplaced) void add();
          }}
        >
          <WayField field={field} />
          {misplaced && <p className="note">{t.wayOnce}</p>}
          <div className="row">
            <button type="button" className="plain" onClick={() => setShow('ways')}>
              {t.cancel}
            </button>
            <button type="submit" className="primary grow" disabled={!ready || misplaced}>
              {t.save}
            </button>
          </div>
        </form>
      </Sheet>
    );
  return (
    <Sheet title={t.getPaid} onClose={onClose}>
      <PaymentMethods rows={rows} removeMethod={removeMethod} />
      <button type="button" className="outline wide" onClick={() => setShow('add')}>
        <Plus size={18} aria-hidden />
        {t.add}
      </button>
      {!bon && (
        <button type="button" className="quiet alone" onClick={() => setShow('currency')}>
          {t.otherCurrency}
        </button>
      )}
      {!bon && notices && (
        <>
          <Rule />
          <label className="line notices">
            <Bell size={18} aria-hidden />
            <span className="what">{t.notices}</span>
            <input
              type="checkbox"
              role="switch"
              aria-checked={notices.on}
              checked={notices.on}
              onChange={notices.toggle}
            />
          </label>
        </>
      )}
      {!bon && me.canSignOut && (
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
