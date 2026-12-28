import { type PointerEvent, type ReactNode, useEffect, useRef } from 'react';
import { useLeave } from './motion';
import { ToastArea, useClearToast } from './toasts';

/** Slides out of view, while the shade behind it clears. */
const slideAway = (sheet: HTMLDialogElement) => {
  const shade = document.createElement('div');
  shade.className = 'shade';
  document.body.append(shade, sheet);
  const timing = { duration: 220, fill: 'forwards' } as const;
  const clear = shade.animate({ opacity: 0 }, timing);
  void clear.finished.finally(() => shade.remove());
  return sheet.animate({ transform: 'translateY(100%)' }, { ...timing, easing: 'ease-in' });
};

/** Follows a finger that pulls the sheet down by its top, and closes it when pulled far or fast enough. */
function usePull(onClose: () => void) {
  const pull = useRef({ from: 0, at: 0 });
  const sheet = (e: PointerEvent) => e.currentTarget.closest('dialog')!;
  const distance = (e: PointerEvent) => Math.max(0, e.clientY - pull.current.from);
  const isPulling = (e: PointerEvent) => e.currentTarget.hasPointerCapture(e.pointerId);
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      pull.current = { from: e.clientY, at: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      if (isPulling(e)) sheet(e).style.transform = `translateY(${distance(e)}px)`;
    },
    onPointerUp: (e: PointerEvent) => {
      if (!isPulling(e)) return;
      const speed = distance(e) / (e.timeStamp - pull.current.at || 1);
      if (distance(e) > 120 || (distance(e) > 24 && speed > 0.5)) return onClose();
      const { transform } = sheet(e).style;
      sheet(e).style.transform = '';
      sheet(e).animate([{ transform }, { transform: 'none' }], {
        duration: 200,
        easing: 'ease-out',
      });
    },
    onPointerCancel: (e: PointerEvent) => {
      sheet(e).style.transform = '';
    },
  };
}

export function Sheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useLeave<HTMLDialogElement>(slideAway);
  const pull = usePull(props.onClose);
  const clear = useClearToast();
  useEffect(() => {
    clear(); // an older message would cover what is in the sheet
    const before = document.activeElement;
    ref.current?.showModal();
    // Only a field is worth starting in. On a button, an iPhone would draw a ring around it.
    if (!document.activeElement?.matches('input, textarea')) ref.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected)
        before.focus({ preventScroll: true });
    };
  }, [clear, ref]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes it, through onCancel
    <dialog
      ref={ref}
      className="sheet"
      tabIndex={-1}
      aria-label={props.title}
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
      onClick={(e) => e.target === ref.current && props.onClose()}
    >
      <div className="sheet-body">
        <h2 className="sheet-top" {...pull}>
          {props.title}
        </h2>
        {props.children}
      </div>
      <ToastArea />
    </dialog>
  );
}
