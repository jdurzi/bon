import { useSyncExternalStore } from 'react';
import { storage } from './storage';

/** Chrome's own question, which it hands over so the app can choose the moment. */
type InstallEvent = Event & { prompt: () => Promise<{ outcome: string }> };

const { userAgent, maxTouchPoints } = navigator;
// An iPad says it is a Mac, but no Mac has a touch screen.
const isApple = /iPhone|iPad/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1);
const isInstalled = matchMedia('(display-mode: standalone)').matches;

let question: InstallEvent | null = null;
let hidden = isInstalled || storage.get('installed') !== null;
const listeners = new Set<() => void>();
const ping = () => {
  for (const listener of listeners) listener();
};

/** Doesn't ask again on this phone. */
export function hideInstall() {
  storage.set('installed', '1');
  hidden = true;
  ping();
}
window.addEventListener('beforeinstallprompt', (event) => {
  if (!matchMedia('(pointer: coarse)').matches) return; // computers have their own button for it
  event.preventDefault();
  question = event as InstallEvent;
  ping();
});
window.addEventListener('appinstalled', hideInstall);

// While it starts, an iPhone shows a picture of exactly the size of its screen, or else black.
if (isApple && !isInstalled) {
  const link = document.createElement('link');
  link.rel = 'apple-touch-startup-image';
  link.href = `/launch/${screen.width * devicePixelRatio}/${screen.height * devicePixelRatio}`;
  document.head.append(link);
}

export async function askInstall() {
  const answer = await question?.prompt();
  question = null; // it works only once
  if (answer?.outcome === 'accepted') hideInstall();
  else ping();
}

/** How this phone can put Bon on the home screen: by itself, with a few steps by hand, or not. */
export const useInstall = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => (hidden ? null : question ? 'ask' : isApple ? 'steps' : null),
  );
