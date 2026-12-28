import { expect } from '@playwright/test';
import { test } from './server';

test('Bon can be installed, and a guest who keeps a link gets that link', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ start_url: '/', display: 'standalone', lang: 'en' });
  const icons = manifest.icons.map((icon: { src: string }) => icon.src);
  for (const icon of [...icons, '/apple-touch-icon.png', '/favicon.ico', '/favicon.svg']) {
    const type = (await request.get(icon)).headers()['content-type'];
    expect(type, icon).toContain('image/');
  }
  const launch = await request.get('/launch/1206/2622', { timeout: 15_000 });
  expect(launch.headers()['content-type']).toBe('image/png');
  const png = await launch.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1206, 2622]);
  expect((await request.get('/launch/90000/90000')).status()).toBe(400);
  const more = await Promise.all(Array.from({ length: 10 }, () => request.get('/launch/640/640')));
  expect(more.some((response) => response.status() === 429)).toBe(true);
  expect(await (await request.get('/')).text()).toContain('rel="manifest"');
  expect(await (await request.get('/b/example')).text()).not.toContain('rel="manifest"');
});

test('Bon opens without a connection, and keeps no bills on the phone', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByRole('button', { name: 'New receipt' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(async () => (await (await caches.open('bon')).keys()).length))
    .toBeGreaterThan(2);
  const kept = await page.evaluate(async () =>
    (await (await caches.open('bon')).keys()).map((request) => new URL(request.url).pathname),
  );
  expect(kept.filter((path) => path !== '/' && !path.startsWith('/assets/'))).toEqual([]);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: 'New receipt' })).toBeVisible();
});

test('going back really goes back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New receipt' }).click();
  const before = await page.evaluate(() => history.length);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL('/');
  await page.getByRole('button', { name: 'New receipt' }).click();
  expect(await page.evaluate(() => history.length)).toBe(before);
});

test('a sheet closes when it is pulled down, and stays after a small pull', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  const isStill = () =>
    sheet.evaluate((it) => Promise.all(it.getAnimations().map((slide) => slide.finished)));
  await isStill();
  const box = (await page.locator('.sheet-top').boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  const pull = async (distance: number) => {
    const at = (y: number) => [{ x: 200, y: box.y + 12 + y }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let part = 1; part <= 5; part++) {
      const touchPoints = at((distance * part) / 5);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await pull(20);
  await isStill();
  await expect(sheet).toBeVisible();
  await pull(200);
  await expect(sheet).toHaveCount(0);
});
