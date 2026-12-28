import { type ReactNode, useRef } from 'react';
import type { Photos } from './usePhotos';

/** Opens the camera, or a menu with photos and files. What a phone scans is a PDF there. */
export function PhotoButton(props: {
  photos: Photos;
  /** The server reads photos; without that, only a PDF with text in it can be read. */
  canRead: boolean;
  camera?: boolean;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const files = props.canRead ? 'image/*,application/pdf' : 'application/pdf';
  const accept = props.camera ? 'image/*' : files;
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        capture={props.camera ? 'environment' : undefined}
        multiple={!props.camera}
        hidden
        onChange={(e) => {
          const chosen = [...(e.target.files ?? [])];
          e.target.value = ''; // so the same photo can be chosen again
          void props.photos.add(chosen);
        }}
      />
      <button
        type="button"
        className={props.className}
        aria-label={props.label}
        disabled={props.photos.reading}
        onClick={() => input.current?.click()}
      >
        {props.children}
      </button>
    </>
  );
}
