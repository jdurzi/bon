import { type ReactNode, useRef } from 'react';
import type { Photos } from './usePhotos';

/** Opens the camera or the photo library. */
export function PhotoButton(props: {
  photos: Photos;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ''; // so the same photo can be chosen again
          void props.photos.add(files);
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
