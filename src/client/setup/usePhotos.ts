import { useEffect, useRef, useState } from 'react';
import { addsUp, type Parsed, parseBest, type Word } from '../../shared/parse-receipt';
import { ApiError, api } from '../api';
import { shrinkPhoto } from './photo';

type Page = { photo: Blob; words?: Word[] };

/** One photo, or every page of a PDF. The code for PDFs is only loaded when someone brings one. */
async function pagesOf(file: File): Promise<Page[]> {
  try {
    if (file.type !== 'application/pdf') return [{ photo: await shrinkPhoto(file) }];
    const { readPdf } = await import('./pdf');
    return await readPdf(file);
  } catch {
    throw new ApiError('photo');
  }
}

/** Reads photos and PDFs one by one, and keeps them on screen to compare with. */
export function usePhotos(
  canRead: boolean,
  onRead: (read: Parsed) => void,
  onFail: (error: unknown) => void,
) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [],
  );
  const read = async ({ photo, words }: Page) => {
    // Text that is already in the file beats reading a picture of it.
    const written = words?.length ? parseBest([words]) : null;
    if (written && (addsUp(written) || !canRead)) return written;
    if (!canRead) throw new ApiError('photo');
    return api<Parsed>('/api/ocr', 'POST', photo);
  };
  const add = async (files: File[]) => {
    if (!files.length) return;
    setReading(true);
    try {
      for (const file of files)
        for (const page of await pagesOf(file)) {
          const url = URL.createObjectURL(page.photo);
          urls.current.push(url);
          setPhotos((p) => [...p, url]);
          onRead(await read(page));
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
