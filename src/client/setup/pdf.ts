import {
  GlobalWorkerOptions,
  getDocument,
  type PDFPageProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { Word } from '../../shared/parse-receipt';
import { toPhoto } from './photo';

GlobalWorkerOptions.workerSrc = worker;
const MAX_PAGES = 5;

export type Page = { photo: Blob; words: Word[] };

/** A picture of each page, and the text in it, if any: a receipt by email has text, a scan does not. */
export async function readPdf(file: File): Promise<Page[]> {
  const task = getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const pages: Page[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const page = await pdf.getPage(n);
      pages.push({ photo: await draw(page), words: await wordsOf(page) });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

async function draw(page: PDFPageProxy) {
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 2400 / Math.max(width, height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return toPhoto(canvas);
}

/** PDF text is placed from the bottom of the page, and what we read runs from the top. */
async function wordsOf(page: PDFPageProxy): Promise<Word[]> {
  const { height } = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  return items.flatMap((item) =>
    'str' in item && item.str.trim()
      ? [
          {
            text: item.str,
            x: item.transform[4],
            y: height - item.transform[5] - item.height,
            w: item.width,
            h: item.height,
          },
        ]
      : [],
  );
}
