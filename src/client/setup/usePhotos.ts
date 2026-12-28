import { useEffect, useRef, useState } from 'react';
import type { Parsed } from '../../shared/parse-receipt';
import { api, shrinkPhoto } from '../api';

/** Sends photos to be read, one by one, and keeps them on screen to compare with. */
export function usePhotos(onRead: (read: Parsed) => void, onFail: (error: unknown) => void) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [],
  );
  const add = async (files: File[]) => {
    if (!files.length) return;
    setReading(true);
    try {
      for (const file of files) {
        const photo = await shrinkPhoto(file);
        const url = URL.createObjectURL(photo);
        urls.current.push(url);
        setPhotos((p) => [...p, url]);
        onRead(await api<Parsed>('/api/ocr', 'POST', photo));
      }
    } catch (e) {
      onFail(e);
    } finally {
      setReading(false);
    }
  };
  return { photos, reading, add };
}
export type Photos = ReturnType<typeof usePhotos>;
