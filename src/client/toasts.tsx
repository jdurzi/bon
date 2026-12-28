import { AnimatePresence, motion } from 'motion/react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ApiError } from './api';
import { useCopy } from './i18n';

type Undo = { label: string; run: () => void };
type Message = { text: string; key: number; undo?: Undo };
type Show = (text: string, undo?: Undo) => void;
const ShowContext = createContext<Show>(() => {});
const MessageContext = createContext<{ message: Message | null; clear: () => void }>({
  message: null,
  clear: () => {},
});

export const useToast = () => useContext(ShowContext);
export const useClearToast = () => useContext(MessageContext).clear;
export function useErrorText() {
  const { t } = useCopy();
  return useCallback(
    (e: unknown) => {
      if (!(e instanceof ApiError)) return t.errors.server;
      return e.code === 'offline' ? t.offline : (t.errors[e.code] ?? t.errors.server);
    },
    [t],
  );
}
/** Shows what went wrong, in words. */
export function useFail() {
  const toast = useToast();
  const text = useErrorText();
  return useCallback((e: unknown) => toast(text(e)), [toast, text]);
}

export function Toasts({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  const timer = useRef(0);
  const clear = useCallback(() => setMessage(null), []);
  const show = useCallback<Show>(
    (text, undo) => {
      window.clearTimeout(timer.current);
      setMessage({ text, key: Date.now(), undo });
      timer.current = window.setTimeout(clear, undo ? 6000 : 2600);
    },
    [clear],
  );
  const current = useMemo(() => ({ message, clear }), [message, clear]);
  return (
    <ShowContext value={show}>
      <MessageContext value={current}>
        {children}
        <ToastArea />
      </MessageContext>
    </ShowContext>
  );
}

/** Also part of every open sheet: a sheet covers the page and hides it from screen readers. */
export function ToastArea() {
  const { message, clear } = useContext(MessageContext);
  return (
    <div className="toast-area" role="status">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message.key}
            className="toast"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {message.text}
            {message.undo && (
              <button
                type="button"
                onClick={() => {
                  message.undo?.run();
                  clear();
                }}
              >
                {message.undo.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
