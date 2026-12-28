// Downloads the text recognition models at one fixed version and checks them.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const base =
  'https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/b703cc4d45acb2fd6efa0f1de1abc2c6d2938730';
const files = {
  'detection/ort/PP-OCRv6_small_det.ort':
    'c21be8d8268f0f45e2693b1d52432a290a56d008f6c1ff28b4baa7c35bab250e',
  'recognition/ort/PP-OCRv6_small_rec.ort':
    '40bccd9fa3ae2d14d724bf9d020c8f0edfc801489477b92f7449162a538366df',
  'recognition/ppocrv6_dict.txt':
    '41557512862dfe31970cf22407742b629725461dd84c0d8771bde9c87c2202c8',
};
const dir = process.argv[2] ?? 'models';
await mkdir(dir, { recursive: true });
await Promise.all(
  Object.entries(files).map(async ([path, sha256]) => {
    const res = await fetch(`${base}/${path}`);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    const data = Buffer.from(await res.arrayBuffer());
    if (createHash('sha256').update(data).digest('hex') !== sha256)
      throw new Error(`${path} is not the file it should be`);
    await writeFile(`${dir}/${path.split('/').at(-1)}`, data);
  }),
);
