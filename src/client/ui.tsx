import { Languages, RotateCcw, Trash2 } from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import type { Person } from '../shared/split';
import { ApiError } from './api';
import { toggleLang, useCopy } from './i18n';
import { formatCents, money } from './money';
import { count } from './motion';
import { Sheet } from './Sheet';
import { useErrorText } from './toasts';

// Marker inks. Each is dark enough for white initials.
export const INKS = [
  '#c2361f',
  '#1f63c4',
  '#8a5a00',
  '#7b3fb5',
  '#0b7d6e',
  '#c02673',
  '#46720c',
  '#4a4fc9',
  '#a8480b',
  '#0c7396',
  '#8b2f4b',
  '#565a61',
];
export const ink = (color: number) => ({ '--ink': INKS[color % INKS.length] }) as CSSProperties;

export function Avatar({ p, small }: { p: Pick<Person, 'name' | 'color'>; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={small ? 'avatar small' : 'avatar'}
      style={ink(p.color)}
      title={p.name}
    >
      {[...p.name][0]?.toUpperCase()}
    </span>
  );
}
export const Avatars = ({ people, small }: { people: Person[]; small?: boolean }) => (
  <span className="avatars" role="img" aria-label={people.map((p) => p.name).join(', ')}>
    {people.map((p) => (
      <Avatar key={p.id} p={p} small={small} />
    ))}
  </span>
);

/** An amount that counts to its new value. */
export function Amount({
  cents,
  currency,
  className = '',
}: {
  cents: number;
  currency: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(cents);
  useEffect(
    () =>
      count(shown.current, cents, (value) => {
        shown.current = value;
        if (ref.current) ref.current.textContent = formatCents(Math.round(value));
      }),
    [cents],
  );
  return (
    <span className={`num ${className}`}>
      <span aria-hidden ref={ref}>
        {formatCents(shown.current)}
      </span>
      <span className="sr">{money(cents, currency)}</span>
    </span>
  );
}

/** A new page or step moves the focus to its heading, but not when the app has just opened. */
let opened = false;
export function Paper({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const page = ref.current;
    if (opened && page && !page.contains(document.activeElement)) {
      const heading = page.querySelector('h1') ?? page;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    opened = true;
  }, []);
  return (
    <main ref={ref} tabIndex={-1} className="paper-wrap">
      <div className="paper">{children}</div>
    </main>
  );
}
export const Rule = () => <hr className="rule" />;
/** A titled part of the bon, set apart by space and a dashed line. */
export const Section = ({
  title,
  aside,
  children,
  quiet,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  quiet?: boolean;
}) => (
  <section className="section" data-quiet={quiet}>
    <h2>
      <span>{title}</span>
      {aside !== undefined && <span className="num">{aside}</span>}
    </h2>
    {children}
  </section>
);

export function LangButton() {
  const { t } = useCopy();
  return (
    <button
      type="button"
      className="icon-btn on-table"
      onClick={toggleLang}
      aria-label={t.language}
      title={t.language}
    >
      <Languages size={20} />
    </button>
  );
}

export const Stamp = ({ children }: { children: ReactNode }) => (
  <div className="stamp">{children}</div>
);

/** A page that could not be loaded, with a way to try again unless it is gone for good. */
export function LoadError(props: { error: unknown; gone?: string; onRetry: () => void }) {
  const { error, onRetry } = props;
  const { t } = useCopy();
  const text = useErrorText();
  const gone = error instanceof ApiError && error.code === 'gone';
  return (
    <Paper>
      <p className="lead">{(gone && props.gone) || text(error)}</p>
      {!gone && (
        <div className="after">
          <button type="button" className="plain" onClick={onRetry}>
            <RotateCcw size={18} aria-hidden />
            {t.retry}
          </button>
        </div>
      )}
    </Paper>
  );
}

export function DeleteSheet(props: { onClose: () => void; onDelete: () => Promise<void> }) {
  const { t } = useCopy();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    await props.onDelete();
    setBusy(false);
  };
  return (
    <Sheet title={t.delSure} onClose={props.onClose}>
      <div className="row">
        <button type="button" className="plain" onClick={props.onClose}>
          {t.cancel}
        </button>
        <button type="button" className="primary danger grow" disabled={busy} onClick={remove}>
          <Trash2 size={18} aria-hidden />
          {t.delYes}
        </button>
      </div>
    </Sheet>
  );
}

export const names = (people: { name: string }[], lang: string) =>
  new Intl.ListFormat(lang, { type: 'conjunction' }).format(people.map((p) => p.name));
