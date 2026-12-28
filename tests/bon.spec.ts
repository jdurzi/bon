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
  await button(page, 'Share').click();
  await expect(
    button(page, 'My items')
      .or(page.getByRole('link', { name: 'My items' }))
      .or(page.getByText('Still to pay'))
      .first(),
  ).toBeVisible();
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
  await expect(button(page, 'Jordan')).toHaveAttribute('aria-pressed', 'true');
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
      await expect(page.getByLabel('Currency')).toHaveCount(0); // there is nothing to choose
      await page.getByRole('textbox', { name: 'Amount' }).fill('45');
    },
    ['Anna', 'Bram'],
    'https://tikkie.me/pay/example',
  );
  const anna = await openAs(browser, link, 'Anna');
  await expect(anna.getByRole('button', { name: /^Copy €/ })).toContainText('15.00');
  // Other links stay exactly as they are.
  const open = anna.getByRole('link', { name: 'Copy and open Tikkie' });
  await expect(open).toHaveAttribute('href', 'https://tikkie.me/pay/example');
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
  await button(page, 'Share').click();
  await expect(
    button(page, 'My items')
      .or(page.getByRole('link', { name: 'My items' }))
      .or(page.getByText('Still to pay'))
      .first(),
  ).toBeVisible();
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

test('an IBAN next to the link, with everything ready to copy', async ({ page }) => {
  // Settings belong to the owner, and other tests run at the same time.
  await page.route('**/api/b/**', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const transfer = {
      kind: 'iban',
      name: 'J. Example',
      shown: 'NL91 ABNA 0417 1643 00',
      value: 'NL91ABNA0417164300',
    };
    await route.fulfill({ response, json: { ...body, transfer } });
  });
  const link = await makeBon(
    page,
    async () => {
      await button(page, 'Amount').click();
      await page.getByLabel('What was it for?').fill('Dinner');
      await page.getByRole('textbox', { name: 'Amount' }).fill('45');
    },
    ['Anna', 'Bram'],
    'https://revolut.me/example',
  );
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(link);
  await button(page, 'Jordan').click(); // the owner's own phone, but now for Anna
  await button(page, 'Anna').click();
  await button(page, 'Next').click();
  await expect(page.getByRole('link', { name: 'Pay now' })).toHaveAttribute(
    'href',
    'https://revolut.me/example?currency=EUR&amount=1500&note=Anna%20-%20Dinner',
  );
  await button(page, 'Or transfer it yourself').click();
  await button(page, /IBAN: NL91 ABNA 0417 1643 00/).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('NL91ABNA0417164300');
  await expect(button(page, /Reference: Anna - Dinner/)).toBeVisible();
});

test('what someone else picks appears by itself, also after your own taps', async ({
  page,
  browser,
}) => {
  const link = await makeBon(
    page,
    async () => {
      await button(page, 'Paste').click();
      await page
        .getByLabel('Paste the receipt text')
        .fill('Bistro\n1 Wine 30,00\n1 Soup 8,00\nTotal 38,00');
      await button(page, 'Read receipt').click();
    },
    ['Anna', 'Bram'],
    'bunq.me/example',
  );
  const anna = await openAs(browser, link, 'Anna');
  await button(anna, /^Wine/).click();
  await expect(anna.getByText('30.00', { exact: true }).last()).toBeVisible();
  const bram = await openAs(browser, link, 'Bram');
  await button(bram, /^Wine/).click();
  await expect(button(anna, /Wine.*Bram/)).toContainText('15.00', { timeout: 6000 });
});

test('nobody gets stuck: a wrong total, an empty choice, and something left over', async ({
  page,
  browser,
}) => {
  await page.goto('/new');
  await button(page, 'Paste').click();
  await page
    .getByLabel('Paste the receipt text')
    .fill('Bistro\n2 Soup 16,00\n1 Tea 3,00\nTotal 21,00');
  await button(page, 'Read receipt').click();
  await expect(page.getByText('2.00 missing')).toBeVisible();
  await expect(button(page, 'Next')).toBeDisabled();
  await button(page, 'Add the difference of 2.00').click();
  await button(page, 'Next').click();
  await page.getByLabel('Name', { exact: true }).fill('Anna');
  await button(page, 'Next').click();
  await linkField(page).fill('bunq.me/example');
  await button(page, 'Share').click();
  await expect(page.getByRole('link', { name: 'My items' })).toBeVisible();
  const id = new URL(page.url()).pathname;
  const { token } = await (await page.request.get(`/api/bons${id}`)).json();

  const anna = await openAs(browser, `/b/${token}`, 'Anna');
  await button(anna, 'Pay').click();
  await expect(anna.getByRole('dialog')).toContainText('You haven’t picked anything yet');
  await anna.getByRole('dialog').getByRole('button', { name: 'Pick' }).click();
  await button(anna, 'Soup 1: free').click();
  await button(anna, 'Pay').click();
  await button(anna, 'Looks right').click();
  // After a visit to the bank, the page does not ask to pay again.
  const link = anna.getByRole('link', { name: 'Pay now' });
  await link.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await link.click();
  await expect(anna.getByText('Paid? Jordan will tick it off.')).toBeVisible();

  await page.reload();
  await button(page, /^Anna/).click();
  await button(page, 'Received').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await button(page, /^Tea/).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anna' }).click();
  await button(page, 'Save').click();
  // A new amount on the page that was still open: not paid yet.
  await expect(anna.getByRole('link', { name: 'Pay now' })).toHaveAttribute(
    'href',
    /amount=3\.00/,
    {
      timeout: 8000,
    },
  );
  // The title can still be corrected.
  await button(page, 'Edit receipt').click();
  await page.getByLabel('What was it for?').fill('Bistro on Friday');
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { name: 'Bistro on Friday' })).toBeVisible();
});

test('typing lines: the total follows, and a line stays open while you work in it', async ({
  page,
}) => {
  await page.goto('/new');
  await button(page, 'Type').click();
  await page.getByLabel('What was it for?').fill('Lunch');
  await page.getByRole('textbox', { name: 'Item' }).pressSequentially('Soup');
  await page.getByLabel(/^Price/).pressSequentially('12.50');
  await expect(page.getByLabel(/^Price/)).toHaveValue('12.50');
  await expect(page.getByText('Adds up')).toBeVisible();
  await button(page, 'Add line').click();
  await page.getByRole('textbox', { name: 'Item' }).pressSequentially('Tea');
  await page.getByLabel(/^Price/).pressSequentially('3');
  await expect(button(page, /^Soup/)).toBeVisible();
  await expect(page.getByLabel('Total')).toHaveAttribute('placeholder', '15.50');
  await expect(button(page, 'Next')).toBeEnabled();
});

test('a Dutch phone shows a comma, also with Bon in English', async ({ page, browser }) => {
  const link = await makeBon(
    page,
    async () => {
      await button(page, 'Amount').click();
      await page.getByLabel('What was it for?').fill('Cinema');
      await page.getByRole('textbox', { name: 'Amount' }).fill('45');
    },
    ['Anna', 'Bram'],
    'https://bunq.me/example',
  );
  const anna = await (await browser.newContext({ locale: 'nl-NL' })).newPage();
  await anna.goto(link);
  await button(anna, 'Anna').click();
  await button(anna, 'Next').click();
  await expect(button(anna, /^Copy €/)).toContainText('15,00');
});

test('a receipt that came as a PDF is read without a photo', async ({ page, browser }) => {
  const paper = await (await browser.newContext()).newPage();
  await paper.setContent(`<h1>Bistro Example</h1><table width="400">
    <tr><td>2 Steak</td><td align="right">40,00</td></tr>
    <tr><td>2 Tea</td><td align="right">7,00</td></tr>
    <tr><td>Total</td><td align="right">47,00</td></tr></table>`);
  const buffer = await paper.pdf();
  let asked = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/api/ocr')) asked++;
  });
  await page.goto('/new');
  await expect(button(page, 'Take a photo')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Photo or PDF').click();
  await (await chooser).setFiles({ name: 'receipt.pdf', mimeType: 'application/pdf', buffer });
  await expect(page.getByRole('status').filter({ hasText: 'Adds up' })).toBeVisible();
  await expect(button(page, /Steak/).first()).toBeVisible();
  expect(asked).toBe(0);
});

test('switching owners without signing out isolates new drafts', async ({ page }) => {
  let draftScope = 'first';
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), draftScope } });
  });
  await page.goto('/new');
  await button(page, 'Amount').click();
  const title = page.getByLabel('What was it for?');
  await title.fill('Private dinner');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('bon:draft:first:new')))
    .toContain('Private dinner');
  draftScope = 'second';
  await page.reload();
  await button(page, 'Amount').click();
  await expect(title).toHaveValue('');
  draftScope = 'first';
  await page.reload();
  await expect(title).toHaveValue('Private dinner');
});

test('editing a transfer-only bill keeps the payment link empty', async ({ page }) => {
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        payUrl: 'https://bunq.me/default',
        accounts: { iban: { value: 'NL91ABNA0417164300', name: 'J. Example' } },
      },
    });
  });
  await page.route('**/api/bons/example', (route) =>
    route.fulfill({
      json: {
        id: 'example',
        open: true,
        title: 'Dinner',
        totalCents: 1000,
        currency: 'EUR',
        payUrl: '',
        people: [{ id: 'p', name: 'Anna', owner: false, color: 1, groupId: null }],
        lines: [{ id: 'l', name: 'Dinner', table: true, qty: 1, cents: 1000 }],
        groups: [],
        claims: [],
      },
    }),
  );
  await page.goto('/example/edit');
  await button(page, 'Next').click();
  await button(page, 'Next').click();
  await expect(linkField(page)).toHaveValue('');
});
