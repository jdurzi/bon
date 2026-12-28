import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Word } from '../shared/parse-receipt';
import { fail } from './errors';

const dev = import.meta.url.endsWith('.ts');
const child = fileURLToPath(new URL(dev ? './ocr-child.ts' : './ocr-child.js', import.meta.url));
const TIMEOUT = 45_000;
let running = false;

/** Longer than any photo the app sends; a small file can still unpack into gigabytes. */
const MAX_SIDE = 4096;

/** Reads width and height from a JPEG's header, without unpacking the picture. */
export function jpegSize(b: Buffer): { width: number; height: number } | null {
  if (b.readUInt16BE(0) !== 0xffd8) return null;
  let at = 2;
  while (at + 9 < b.length && b[at] === 0xff) {
    const marker = b[at + 1]!;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) return { height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7) };
    at += 2 + b.readUInt16BE(at + 2);
  }
  return null;
}

/** Reads one photo at a time. The photo is only ever held in memory. */
export async function readPhoto(photo: Buffer): Promise<Word[][]> {
  const size = photo.length > 10 ? jpegSize(photo) : null;
  if (!size || Math.max(size.width, size.height) > MAX_SIDE) throw fail('photo');
  if (running) throw fail('busy');
  running = true;
  try {
    return await new Promise<Word[][]>((resolve, reject) => {
      // Only what the child needs: it gets no secrets, and the OCR runtime must not send usage data to Microsoft.
      const env = {
        PATH: process.env.PATH,
        HOME: '/tmp',
        MODELS_DIR: process.env.MODELS_DIR,
        ORT_DISABLE_TELEMETRY: '1',
      };
      const p = spawn(process.execPath, [...(dev ? ['--import', 'tsx'] : []), child], {
        env: env as NodeJS.ProcessEnv,
        stdio: ['pipe', 'pipe', 'inherit'],
        timeout: TIMEOUT,
        killSignal: 'SIGKILL',
      });
      let out = '';
      p.stdout.setEncoding('utf8').on('data', (d: string) => (out += d));
      p.stdin.on('error', () => {});
      p.on('error', reject);
      p.on('close', (code) => {
        if (code !== 0) return reject(fail('photo'));
        try {
          resolve(JSON.parse(out));
        } catch {
          reject(fail('photo'));
        }
      });
      p.stdin.end(photo);
    });
  } finally {
    running = false;
  }
}
