import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCopy } from '../i18n';
import { DeleteSheet, Rule } from '../ui';

/** A shared bon is deleted from its own page; an unfinished one from here, at any step. */
export function DeleteDraft({ onDelete }: { onDelete: () => Promise<void> }) {
  const { t } = useCopy();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Rule />
      <div className="after erase">
        <button type="button" className="plain faint" onClick={() => setAsking(true)}>
          <Trash2 size={18} aria-hidden />
          {t.del}
        </button>
      </div>
      {asking && <DeleteSheet onClose={() => setAsking(false)} onDelete={onDelete} />}
    </>
  );
}
