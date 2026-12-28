import { Check, Languages, RotateCcw, Trash2 } from 'lucide-react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react';
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { fillsIn, serviceOf, tidyLink } from '../shared/pay-link';
import type { Person } from '../shared/split';
import { ApiError } from './api';
import { toggleLang, useCopy } from './i18n';
import { formatCents, money } from './money';
import { ToastArea, useClearToast, useErrorText } from './toasts';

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
    <AnimatePresence initial={false} mode="popLayout">
      {people.map((p) => (
        <motion.span
          key={p.id}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 28 }}
        >
          <Avatar p={p} small={small} />
        </motion.span>
      ))}
    </AnimatePresence>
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
  const still = useReducedMotion();
  useEffect(() => {
    const write = (v: number) => {
      shown.current = v;
      if (ref.current) ref.current.textContent = formatCents(Math.round(v));
    };
    if (still) return write(cents);
    const a = animate(shown.current, cents, { duration: 0.35, ease: 'easeOut', onUpdate: write });
    return () => a.stop();
  }, [cents, still]);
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
  const still = useReducedMotion();
  return (
    <motion.main
      ref={ref}
      tabIndex={-1}
      className="paper-wrap"
      initial={still ? false : { y: -36, clipPath: 'inset(0 -40px 100% -40px)' }}
      animate={{ y: 0, clipPath: 'inset(0 -40px -40px -40px)' }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="paper">{children}</div>
    </motion.main>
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

export function Stamp({ children }: { children: ReactNode }) {
  return (
    <motion.div
      className="stamp"
      initial={{ scale: 2.2, opacity: 0, rotate: -2 }}
      animate={{ scale: 1, opacity: 1, rotate: -8 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.25 }}
    >
      {children}
    </motion.div>
  );
}

export function Sheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const clear = useClearToast();
  useEffect(() => {
    clear(); // an older message would cover what is in the sheet
    const before = document.activeElement;
    ref.current?.showModal();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, [clear]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes it, through onCancel
    <dialog
      ref={ref}
      className="sheet"
      aria-label={props.title}
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
      onClick={(e) => e.target === ref.current && props.onClose()}
    >
      <div className="sheet-body">
        <h2>{props.title}</h2>
        {props.children}
      </div>
      <ToastArea />
    </dialog>
  );
}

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

/** The payment link field, with what Bon does with that link under it. */
export function LinkField(props: {
  value: string;
  /** What it should work for: one of these is enough. */
  currencies: string[];
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  const { t } = useCopy();
  const note = useId();
  const link = tidyLink(props.value);
  const good = props.currencies.some((c) => fillsIn(link, c));
  const { name, only } = serviceOf(link) ?? {};
  const euro = props.currencies.includes('EUR');
  const about = () => {
    if (only && !props.currencies.includes(only)) return t.linkOnly(only);
    if (name === 'Tikkie') return t.tikkieHint;
    if (!good) return euro ? t.linkHint : t.linkHintAbroad;
    return t.linkBunq;
  };
  return (
    <>
      <input
        className="field"
        type="text"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-label={t.link}
        aria-describedby={note}
        placeholder={euro ? t.linkExample : t.linkExampleAbroad}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        autoFocus={props.autoFocus}
      />
      <p id={note} className="note link-note" data-ok={good}>
        {good && <Check size={16} strokeWidth={3} aria-hidden />}
        {about()}
      </p>
    </>
  );
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}
export const names = (people: { name: string }[], lang: string) =>
  new Intl.ListFormat(lang, { type: 'conjunction' }).format(people.map((p) => p.name));
