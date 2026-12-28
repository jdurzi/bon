import { type Browser, expect, type Page, test } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

const linkField = (page: Page) => page.getByRole('textbox', { name: 'Payment link' });

/** The owner's own phone: makes a bon and returns the link for the guests. */
async function makeBon(page: Page, fill: () => Promise<void>, people: string[], payUrl: string) {
  await page.goto('/new');
  await fill();
  await button(page, 'Next').click();
  for (const name of people) {
    await page.getByLabel('Name', { exact: true }).fill(name);
    await button(page, 'Add').click();
  }
  await button(page, 'Next').click();
  await linkField(page).fill(payUrl);
  await button(page, 'Done').click();
  await expect(button(page, 'Share')).toBeVisible();
  const { token } = await (
    await page.request.get(`/api/bons${new URL(page.url()).pathname}`)
  ).json();
  return `/b/${token}`;
}

async function openAs(browser: Browser, link: string, ...names: string[]) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  for (const name of names) await button(page, new RegExp(`^${name}`)).click();
  await button(page, 'Next').click();
  return page;
}

test('a dinner: a couple picks, pays, and adds a forgotten tea', async ({ page, browser }) => {
  const receipt = `Bistro Example
2 Steak 40,00
2 Tea 7,00
Total 47,00`;
  const link = await makeBon(
    page,
    async () => {
      await button(page, 'Paste').click();
      await page.getByLabel('Paste the receipt text').fill(receipt);
      await button(page, 'Read receipt').click();
      await expect(page.getByRole('status').filter({ hasText: 'Adds up' })).toBeVisible();
    },
    ['Anna', 'Bram'],
    'bunq.me/example',
  );

  const guests = await openAs(browser, link, 'Anna', 'Bram');
  await button(guests, 'Steak 1: free').click();
  await guests.getByRole('button', { name: 'Pay', exact: true }).click();
  await button(guests, 'Looks right').click();
  const pay = guests.getByRole('link', { name: 'Pay now' });
  await expect(pay).toHaveAttribute('href', /bunq\.me\/example\?amount=20\.00&description=Anna/);
  await page.reload();

  await button(page, /Anna and Bram/).click();
  await button(page, 'Received').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await guests.reload();
  await expect(guests.getByText('Paid', { exact: true })).toBeVisible();

  // They forgot something: only the difference is left to pay.
  await button(guests, 'Add something').click();
  await button(guests, 'Tea 1: free').click();
  await guests.getByRole('button', { name: 'Pay', exact: true }).click();
  await expect(pay).toHaveAttribute('href', /amount=3\.50/);
  await page.reload();
  await button(page, /Anna and Bram/).click();
  await expect(page.getByRole('dialog')).toContainText('Already paid');
  await button(page, 'Received').click();

  // The owner takes the rest, and everything is settled.
  await page.getByRole('link', { name: 'My items' }).click();
  await button(page, /^Jordan/).click();
  await button(page, 'Next').click();
  for (const item of [/^Steak \d: free$/, /^Tea \d: free$/]) await button(page, item).click();
  await button(page, 'Done').click();
  await button(page, 'Looks right').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await button(page, 'Back').click();
  await expect(page.getByText('All paid')).toBeVisible();
});

test('one amount: guests go straight to paying', async ({ page, browser }) => {
  const link = await makeBon(
    page,
    async () => {
      await button(page, 'Amount').click();
      await page.getByLabel('What was it for?').fill('Cinema');
      await page.getByRole('textbox', { name: 'Amount' }).fill('45');
    },
    ['Anna', 'Bram'],
    'https://tikkie.me/pay/example',
  );
  const anna = await openAs(browser, link, 'Anna');
  await expect(anna.getByRole('button', { name: /Copy amount/ })).toContainText('15.00');
  // Other links stay exactly as they are.
  await expect(anna.getByRole('link', { name: 'Pay now' })).toHaveAttribute(
    'href',
    'https://tikkie.me/pay/example',
  );
});

test('my own payment link is filled in, and one Tikkie leaves it alone', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Settings').click();
  await linkField(page).fill('bunq.me/myname');
  await button(page, 'Save').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto('/new');
  await button(page, 'Amount').click();
  await page.getByLabel('What was it for?').fill('Cake');
  await page.getByRole('textbox', { name: 'Amount' }).fill('20');
  await button(page, 'Next').click();
  await page.getByLabel('Name', { exact: true }).fill('Anna');
  await button(page, 'Add').click();
  await button(page, 'Next').click();
  await expect(linkField(page)).toHaveValue('https://bunq.me/myname');
  await linkField(page).fill('https://tikkie.me/pay/example');
  await button(page, 'Done').click();
  await expect(button(page, 'Share')).toBeVisible();
  expect((await (await page.request.get('/api/me')).json()).payUrl).toBe('https://bunq.me/myname');
});

test('a guest link shows nothing of the owner, and other languages work', async ({
  page,
  browser,
}) => {
  const link = await makeBon(
    page,
    async () => {
      await button(page, 'Amount').click();
      await page.getByLabel('What was it for?').fill('Lunch');
      await page.getByRole('textbox', { name: 'Amount' }).fill('30');
    },
    ['Anna'],
    'https://tikkie.me/pay/example',
  );
  const guest = await (await browser.newContext()).newPage();
  const answer = guest.waitForResponse((r) => r.url().includes('/api/b/'));
  await guest.goto(link);
  const seen = await (await answer).text();
  for (const secret of ['token', 'bon.local', 'tikkie']) expect(seen).not.toContain(secret);
  await button(guest, 'Nederlands').click();
  await expect(guest.getByRole('heading', { name: 'Wie ben je?' })).toBeVisible();
});
