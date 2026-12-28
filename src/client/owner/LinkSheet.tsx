import { useState } from 'react';
import { isLink, tidyLink } from '../../shared/pay-link';
import { useCopy } from '../i18n';
import { LinkField, Sheet } from '../ui';

export function LinkSheet({
  value,
  optional,
  onClose,
  onSave,
}: {
  value: string;
  /** There is an IBAN, so it also works without a link. */
  optional: boolean;
  onClose: () => void;
  onSave: (v: string) => void;
}) {
  const { t } = useCopy();
  const [v, setV] = useState(value);
  const link = tidyLink(v);
  return (
    <Sheet title={t.link} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(link);
        }}
      >
        <LinkField value={v} onChange={setV} />
        <div className="row">
          <button type="button" className="plain" onClick={onClose}>
            {t.cancel}
          </button>
          <button
            type="submit"
            className="primary grow"
            disabled={!isLink(link) && !(optional && !link)}
          >
            {t.save}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
