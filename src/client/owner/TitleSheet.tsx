import { useState } from 'react';
import { useCopy } from '../i18n';
import { Sheet } from '../Sheet';

/** Once someone's amount is fixed, the title is all that can still change. */
export function TitleSheet(props: {
  title: string;
  why: string;
  onClose: () => void;
  onSave: (title: string) => void;
}) {
  const { t } = useCopy();
  const [title, setTitle] = useState(props.title);
  return (
    <Sheet title={t.editTitle} onClose={props.onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          props.onSave(title.trim());
        }}
      >
        <input
          className="field"
          aria-label={t.title}
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
        />
        <p className="note">{props.why}</p>
        <div className="row">
          <button type="button" className="plain" onClick={props.onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="primary grow" disabled={!title.trim()}>
            {t.save}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
