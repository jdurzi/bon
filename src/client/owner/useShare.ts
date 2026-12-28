import type { BonView } from '../../shared/api';
import { hasPicks } from '../../shared/split';
import { copyText } from '../copy';
import { useCopy } from '../i18n';
import { useToast } from '../toasts';

export const guestLink = (bon: BonView) => `${location.origin}/b/${bon.token}`;

/** Opens the phone's share sheet with the guest link, or copies the link where there is none. */
export function useShare() {
  const { t } = useCopy();
  const toast = useToast();
  return async (bon: BonView, message?: string) => {
    const url = guestLink(bon);
    const text = message ?? (hasPicks(bon) ? t.shareText : t.shareAmount)(bon.title);
    if (navigator.share) {
      try {
        return await navigator.share({ text, url });
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    await copyText(message ? `${text} ${url}` : url).then(
      () => toast(t.linkCopied),
      () => toast(url),
    );
  };
}
