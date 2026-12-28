import { useCallback, useEffect, useState } from 'react';
import { useCopy } from './i18n';
import { useToast } from './toasts';

export async function copyText(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  // Browsers only offer the clipboard over https. At home, Bon may run without it.
  const field = document.createElement('textarea');
  field.value = text;
  (document.querySelector('dialog:modal') ?? document.body).append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('copy');
}

/** Copies, and says so for a while; or says that it did not work. */
export function useCopied(shownFor = Number.POSITIVE_INFINITY) {
  const { t } = useCopy();
  const toast = useToast();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!at || shownFor === Number.POSITIVE_INFINITY) return;
    const timer = setTimeout(() => setAt(0), shownFor);
    return () => clearTimeout(timer);
  }, [at, shownFor]);
  const copy = useCallback(
    (text: string) =>
      copyText(text).then(
        () => {
          setAt(Date.now());
          return true;
        },
        () => {
          toast(t.notCopied);
          return false;
        },
      ),
    [toast, t],
  );
  return [at > 0, copy] as const;
}
