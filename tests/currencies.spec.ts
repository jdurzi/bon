import { expect, test } from '@playwright/test';
import { severalUrl } from '../playwright.config';

test.use({ baseURL: severalUrl, permissions: ['clipboard-read', 'clipboard-write'] });

test('an Australian bill is paid with PayID, next to a link that only works in euros', async ({
  page,
  browser,
}) => {
  const button = (name: string) => page.getByRole('button', { name });
  await page.goto('/');
  await button('Settings').click();
  await page.getByLabel('Payment link').fill('bunq.me/example');
  await page.getByLabel('PayID', { exact: true }).fill('0412 345 67');
  await expect(page.getByText('That isn’t a mobile number or email address.')).toBeVisible();
  await page.getByLabel('PayID', { exact: true }).fill('+61 412 345 678');
  await page.getByLabel('Name your bank shows for your PayID').fill('J Example');
  await expect(page.getByLabel('PayID', { exact: true })).toHaveValue('0412 345 678');
  await button('Save').click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await button('New receipt').click();
  await button('Paste').click();
  await page
    .getByLabel('Paste the receipt text')
    .fill('Example Cafe\n2 Flat White $9.00\n1 Smashed Avo $24.50\nBalance due $33.50');
  await button('Read receipt').click();
  await page.getByLabel('Currency').selectOption('AUD');
  await button('Next').click();
  await page.getByLabel('Name', { exact: true }).fill('Anna');
  await button('Add').click();
  await button('Next').click();
  const link = page.getByRole('textbox', { name: 'Payment link' });
  await expect(link).toHaveValue('');
  await link.fill('bunq.me/example');
  await expect(page.getByText('This link only works in EUR.')).toBeVisible();
  await expect(button('Share')).toBeDisabled();
  await link.fill('');
  await button('Share').click();
  await page.waitForURL(/[0-9a-f-]{36}$/);
  const saved = await page.request.get(`/api/bons${new URL(page.url()).pathname}`);
  const { token } = await saved.json();

  const guest = await (await browser.newContext({ baseURL: severalUrl })).newPage();
  await guest.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await guest.goto(`/b/${token}`);
  await guest.getByRole('button', { name: /^Anna/ }).click();
  await guest.getByRole('button', { name: 'Next' }).click();
  await guest.getByRole('button', { name: /Smashed Avo/ }).click();
  await guest.getByRole('button', { name: 'Pay', exact: true }).click();
  await guest.getByRole('button', { name: 'Looks right' }).click();
  await expect(guest.getByRole('button', { name: 'Copy A$ 24.50' })).toBeVisible();
  await expect(guest.getByText('Your bank should show J Example.')).toBeVisible();
  await guest.getByRole('button', { name: 'Copy PayID: 0412 345 678' }).click();
  expect(await guest.evaluate(() => navigator.clipboard.readText())).toBe('0412345678');

  await page.goto('/');
  await expect(page.getByText('A$ 33.50').first()).toBeVisible();
});

test('a plain amount can be in another currency too', async ({ page }) => {
  await page.goto('/new');
  await page.getByRole('button', { name: 'Amount' }).click();
  await expect(page.getByLabel('Currency')).toHaveValue('EUR');
  await page.getByLabel('Currency').selectOption('AUD');
  await page.getByRole('textbox', { name: 'Amount' }).fill('80');
  await page.getByLabel('What was it for?').fill('Concert');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Anna');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('A$ 40.00')).toBeVisible();
});
