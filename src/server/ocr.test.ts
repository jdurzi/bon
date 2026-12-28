import { createCanvas } from '@napi-rs/canvas';
import { expect, it } from 'vitest';
import { jpegSize, readPhoto } from './ocr';

const jpeg = (width: number, height: number) => createCanvas(width, height).toBuffer('image/jpeg');

it('reads the size of a photo without unpacking it', () => {
  expect(jpegSize(jpeg(320, 200))).toEqual({ width: 320, height: 200 });
  expect(jpegSize(Buffer.from('not a photo at all'))).toBeNull();
});
it('refuses what is not a photo, or far too large', async () => {
  await expect(readPhoto(Buffer.from('hi'))).rejects.toMatchObject({ code: 'photo' });
  await expect(readPhoto(jpeg(5000, 10))).rejects.toMatchObject({ code: 'photo' });
});
