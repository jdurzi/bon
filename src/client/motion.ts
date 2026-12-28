import { useLayoutEffect, useRef } from 'react';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const isCalm = () => calm.matches;

type Leave<T> = (element: T, putBack: () => void) => Animation;

/** React removes an element at once. This puts it back for a moment, to play its way out. */
export function useLeave<T extends HTMLElement>(leave: Leave<T>) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      const parent = element?.parentNode;
      if (!element || !parent || isCalm()) return;
      const next = element.nextSibling;
      queueMicrotask(() => {
        // The whole page went away, not just this part of it.
        if (!parent.isConnected || element.isConnected) return;
        element.inert = true;
        element.classList.add('leaving');
        const putBack = () =>
          parent.insertBefore(element, next?.parentNode === parent ? next : null);
        leave(element, putBack).finished.finally(() => element.remove());
      });
    };
  }, [leave]);
  return ref;
}

const height = (element: HTMLElement) => `${element.offsetHeight}px`;

/** The rows below move up into its place. */
export const foldAway: Leave<HTMLElement> = (row, putBack) => {
  putBack();
  return row.animate([{ height: height(row) }, { height: 0, opacity: 0 }], {
    duration: 240,
    easing: 'ease-out',
  });
};

/** Pulled off the receipt, because it is no longer there to pick. */
export const pullAway: Leave<HTMLElement> = (row, putBack) => {
  putBack();
  const full = height(row);
  return row.animate(
    [
      { height: full },
      { height: full, translate: '110%', rotate: '3deg', offset: 0.65 },
      { height: 0, translate: '110%', rotate: '3deg' },
    ],
    { duration: 480, easing: 'ease-in' },
  );
};

export const fadeAway: Leave<HTMLElement> = (element, putBack) => {
  putBack();
  return element.animate({ opacity: 0, translate: '0 8px' }, { duration: 160, easing: 'ease-in' });
};

/** Calls `write` with every value on the way to the new one. */
export function count(from: number, to: number, write: (value: number) => void) {
  if (isCalm() || from === to) {
    write(to);
    return () => {};
  }
  const start = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const part = Math.min(1, Math.max(0, (now - start) / 320));
    write(from + (to - from) * (1 - (1 - part) ** 3));
    if (part < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}

/** A short tick under the finger, on phones that let a website do that. */
const TICKS = '.primary, .item, .slot, .chip, .name, .amount, .stepper button';
document.addEventListener('click', ({ target }) => {
  const pressed = target instanceof Element && target.closest(TICKS);
  if (pressed && !pressed.matches(':disabled') && !isCalm()) navigator.vibrate?.(8);
});
