import { expect, type Page } from '@playwright/test';
import { test } from './server';

/** A phone that counts how often it is asked, and answers what it is told to. */
const phone = (page: Page, answer: NotificationPermission) =>
  page.addInitScript((answer) => {
    const asked = { times: 0 };
    let permission: NotificationPermission = sessionStorage.getItem('granted')
      ? 'granted'
      : 'default';
    Object.assign(window, { asked });
    Object.defineProperty(Notification, 'permission', { get: () => permission });
    Notification.requestPermission = async () => {
      asked.times++;
      permission = answer;
      return answer;
    };
    const subscription = {
      endpoint: 'https://web.push.apple.com/phone',
      toJSON: () => ({
        endpoint: 'https://web.push.apple.com/phone',
        keys: { p256dh: 'BKey', auth: 'auth' },
      }),
      unsubscribe: async () => true,
    };
    let on = false;
    PushManager.prototype.subscribe = async () => {
      on = true;
      return subscription as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async () =>
      on ? (subscription as unknown as PushSubscription) : null;
  }, answer);
const timesAsked = (page: Page) =>
  page.evaluate(() => (window as unknown as { asked: { times: number } }).asked.times);

test('Bon asks for notifications only when the owner presses the switch', async ({ page }) => {
  await phone(page, 'granted');
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const notices = page.getByRole('switch', { name: 'Notify me when someone pays' });
  await expect(notices).not.toBeChecked();
  expect(await timesAsked(page)).toBe(0);

  const saved = page.waitForRequest((r) => r.url().endsWith('/api/notifications'));
  await notices.click();
  expect((await saved).method()).toBe('PUT');
  await expect(notices).toBeChecked();
  expect(await timesAsked(page)).toBe(1);

  const removed = page.waitForRequest((r) => r.url().endsWith('/api/notifications'));
  await notices.click();
  expect((await removed).method()).toBe('DELETE');
  await expect(notices).not.toBeChecked();
});

test('a phone that says no is not asked again, and hears where to change it', async ({ page }) => {
  await phone(page, 'denied');
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const notices = page.getByRole('switch');
  await notices.click();
  await expect(page.getByRole('dialog').getByText('Allow notifications for Bon')).toBeVisible();
  await expect(notices).not.toBeChecked();
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('switch')).not.toBeChecked();
  expect(await timesAsked(page)).toBe(0);
});

test('a message from the server becomes a notification', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['notifications'], { origin: baseURL! });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The test browser has no place to show it, so this looks at what it is asked to show.
  const [bon] = context.serviceWorkers();
  await bon!.evaluate(() => {
    const scope = globalThis as unknown as {
      registration: ServiceWorkerRegistration;
      shown: unknown[];
    };
    scope.shown = [];
    scope.registration.showNotification = async (title, options) =>
      void scope.shown.push([title, options?.body, options?.data, options?.tag]);
  });
  const worker = await context.newCDPSession(page);
  const registered = new Promise<string>((found) =>
    worker.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      if (registrations[0]) found(registrations[0].registrationId);
    }),
  );
  await worker.send('ServiceWorker.enable');
  await worker.send('ServiceWorker.deliverPushMessage', {
    origin: baseURL!,
    registrationId: await registered,
    data: JSON.stringify({
      web_push: 8030,
      notification: {
        title: 'Anna paid €25.00',
        body: 'Check your bank.',
        navigate: '/x',
        tag: 'a',
      },
    }),
  });
  const shown = () => bon!.evaluate(() => (globalThis as unknown as { shown: unknown[] }).shown);
  await expect.poll(shown).toEqual([['Anna paid €25.00', 'Check your bank.', '/x', 'a']]);
});

test('another owner does not inherit push consent on the same phone', async ({ page }) => {
  await phone(page, 'granted');
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bon:notices'))).toBeTruthy();
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), draftScope: 'second' } });
  });
  await page.evaluate(() => sessionStorage.setItem('granted', '1'));
  const requests: string[] = [];
  page.on('request', (req) => {
    if (req.url().endsWith('/api/notifications') && req.method() === 'PUT')
      requests.push(req.method());
  });
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('switch')).not.toBeChecked();
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('bon:notices'))).toBeNull();
});
