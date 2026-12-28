import { ApiError } from '../api';

/** The server refuses anything larger. */
const MAX_SIDE = 3400;

export const toPhoto = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) =>
    canvas.toBlob((b) => (b ? ok(b) : no(new ApiError('photo'))), 'image/jpeg', 0.88),
  );

/** Shrinks a photo in the browser; redrawing it also drops the location stored in the file. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return toPhoto(canvas);
}
