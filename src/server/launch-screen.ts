import { z } from 'zod';

const side = z.coerce.number().int().min(640).max(3000);
export const screenSize = z.object({ width: side, height: side });

/** What an iPhone shows while Bon starts: the logo on the color of the app. */
export async function launchScreen(logo: string, { width, height }: z.infer<typeof screenSize>) {
  // Only needed for the few times someone installs Bon.
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  context.fillStyle = '#6e1f35';
  context.fillRect(0, 0, width, height);
  const size = Math.min(width, height) * 0.45;
  context.drawImage(await loadImage(logo), (width - size) / 2, (height - size) / 2, size, size);
  return canvas.encode('png');
}
