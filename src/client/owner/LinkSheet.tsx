import { useState } from 'react';
import { isLink, suits, tidyLink } from '../../shared/pay-link';
import { useCopy } from '../i18n';
import { LinkField, Sheet } from '../ui';

export function LinkSheet({
  value,
  currency,
  optional,
  onClose,
  onSave,
}: {
  value: string;
  currency: string;
  /** There is an account, so it also works without a link. */
  optional: boolean;
  onClose: () => void;
  onSave: (v: string) => void;
}) {
  const { t } = useCopy();
  const [v, setV] = useState(value);
  const link = tidyLink(v);
  const works = isLink(link) && suits(link, currency);
  return (
    <Sheet title={t.link} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(link);
        }}
      >
        <LinkField value={v} currencies={[currency]} onChange={setV} />
        <div className="row">
          <button type="button" className="plain" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="primary grow" disabled={!works && !(optional && !link)}>
            {t.save}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
