import { useCopy } from '../i18n';

/** Looks like the heading it becomes, and grows with a long name. */
export function TitleField(props: {
  value: string;
  onChange: (title: string) => void;
  onEnter?: () => void;
  autoFocus?: boolean;
}) {
  const { t } = useCopy();
  return (
    <textarea
      className="title-field"
      rows={1}
      aria-label={t.title}
      placeholder={t.title}
      value={props.value}
      maxLength={60}
      autoFocus={props.autoFocus}
      enterKeyHint={props.onEnter ? 'next' : 'done'}
      onChange={(e) => props.onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (props.onEnter) props.onEnter();
        else e.currentTarget.blur();
      }}
    />
  );
}
