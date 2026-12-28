// Runs in its own process: reads one photo from stdin, writes the text boxes as JSON to stdout.
// A crash, a leak or a slow photo therefore never touches the web server.
import { createCanvas, type Image, loadImage } from '@napi-rs/canvas';
import { PaddleOcrService } from 'ppu-paddle-ocr';
import { tilt, type Word } from '../shared/parse-receipt';

const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
const photo = Buffer.concat(chunks);
const dir = process.env.MODELS_DIR ?? './models';
const ocr = new PaddleOcrService({
  model: {
    detection: `${dir}/PP-OCRv6_small_det.ort`,
    recognition: `${dir}/PP-OCRv6_small_rec.ort`,
    charactersDictionary: `${dir}/ppocrv6_dict.txt`,
  },
  // Give memory back between steps, and use one core: more threads fight over a small server and are far slower.
  session: {
    enableCpuMemArena: false,
    enableMemPattern: false,
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
  },
});
await ocr.initialize();
async function read(image: Uint8Array): Promise<Word[]> {
  const { results } = await ocr.recognize(new Uint8Array(image).buffer, {
    flatten: true,
    noCache: true,
  });
  return results.map(({ text, box }) => ({
    text,
    x: box.x,
    y: box.y,
    w: box.width,
    h: box.height,
  }));
}

/** Cuts out the receipt, straightens it and enlarges small print. */
async function closeUp(image: Image, words: Word[]): Promise<Buffer | null> {
  const text = words.filter((w) => w.text.trim());
  if (text.length < 4) return null;
  const height = text.map((w) => w.h).sort((a, b) => a - b)[Math.floor(text.length / 2)]!;
  const left = Math.max(0, Math.min(...text.map((w) => w.x)) - height * 1.5);
  const top = Math.max(0, Math.min(...text.map((w) => w.y)) - height * 1.5);
  const width =
    Math.min(image.width, Math.max(...text.map((w) => w.x + w.w)) + height * 1.5) - left;
  const tall = Math.min(image.height, Math.max(...text.map((w) => w.y + w.h)) + height * 1.5) - top;
  const k = Math.min(3, Math.max(1, 72 / height), 1920 / Math.max(width, tall));
  const canvas = createCanvas(Math.round(width * k), Math.round(tall * k));
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate(-Math.atan(tilt(text)));
  g.scale(k, k);
  g.drawImage(image, -left - width / 2, -top - tall / 2);
  return canvas.toBuffer('image/png');
}

/** The first look only has to find the receipt, so a smaller copy will do. */
const LOOK = 1600;
const image = await loadImage(photo);
const shrink = Math.min(1, LOOK / Math.max(image.width, image.height));
const small = createCanvas(Math.round(image.width * shrink), Math.round(image.height * shrink));
small.getContext('2d').drawImage(image, 0, 0, small.width, small.height);
const first = (await read(small.toBuffer('image/png'))).map((w) => ({
  ...w,
  x: w.x / shrink,
  y: w.y / shrink,
  w: w.w / shrink,
  h: w.h / shrink,
}));
const zoomed = await closeUp(image, first);
const readings = zoomed ? [await read(zoomed), first] : [first];
process.stdout.write(JSON.stringify(readings), () => process.exit(0));
