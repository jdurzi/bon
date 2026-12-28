import { type Browser, expect, type Page } from '@playwright/test';
import { test } from './server';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

const wayField = (page: Page) => page.getByRole('textbox', { name: 'Where should they pay you?' });

/** The owner's own phone: makes a bon and returns the link for the guests. */
async function makeBon(
  page: Page,
  fill: () => Promise<void>,
  people: string[],
  way: string | null,
) {
  await page.goto('/new');
  await fill();
  await button(page, 'Next').click();
  for (const name of people) {
    await page.getByLabel('Name', { exact: true }).fill(name);
    await button(page, 'Add').click();
  }
  await button(page, 'Next').click();
  if (way === null) await button(page, 'Not now').click();
  else {
    await wayField(page).fill(way);
    await button(page, 'Share').click();
  }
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
  const pay = guests.getByRole('link', { name: /^Pay with/ });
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
      await button(page, 'Just the total').click();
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

test('Bon asks how to be paid once, and a Tikkie is for one bill', async ({ page }) => {
  const bill = async () => {
    await button(page, 'Just the total').click();
    await page.getByLabel('What was it for?').fill('Cake');
    await page.getByRole('textbox', { name: 'Amount' }).fill('20');
  };
  await makeBon(page, bill, ['Anna'], 'https://tikkie.me/pay/example');
  await makeBon(page, bill, ['Anna'], 'bunq.me/myname');

  // From now on the bill is shared straight after the people.
  await page.goto('/new');
  await bill();
  await button(page, 'Next').click();
  await page.getByLabel('Name', { exact: true }).fill('Anna');
  await button(page, 'Add').click();
  await button(page, 'Share').click();
  await page.waitForURL(/[0-9a-f-]{36}$/);

  await button(page, 'How you get paid').click();
  await expect(page.getByRole('dialog')).toContainText('bunq.me/myname');
  await expect(page.getByRole('dialog')).not.toContainText('Tikkie');
  await button(page, /^bunq/).click();
  await button(page, 'Remove').click();
  await expect(button(page, /^bunq/)).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();
  await expect(button(page, /^bunq/)).toBeVisible();
});

test('a bill can be shared without saying how to pay', async ({ page, browser }) => {
  const fill = async () => {
    await button(page, 'Just the total').click();
    await page.getByLabel('What was it for?').fill('Cake');
    await page.getByRole('textbox', { name: 'Amount' }).fill('20');
  };
  const link = await makeBon(page, fill, ['Anna'], null);
  const anna = await openAs(browser, link, 'Anna');
  await expect(anna.getByText('You pay Jordan')).toBeVisible();
  await expect(button(anna, 'Copy € 10.00')).toBeVisible();
  await expect(anna.getByRole('link')).toHaveCount(0);
});

test('a guest link shows nothing of the owner, and other languages work', async ({
  page,
  browser,
}) => {
  const link = await makeBon(
    page,
    async () => {
      await button(page, 'Just the total').click();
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

test('an IBAN next to the link, ready to copy', async ({ page, baseURL }) => {
  const iban = { kind: 'iban', value: 'NL91ABNA0417164300', name: 'J. Example' };
  await page.request.put('/api/me', { data: { ways: [iban] }, headers: { origin: baseURL! } });
  await page.goto('/');
  await button(page, 'Settings').click();
  await button(page, 'Add').click();
  await page.getByRole('textbox').fill('revolut.me/example');
  await button(page, 'Save').click();
  await expect(button(page, /^Revolut/)).toBeVisible();
  await page.goto('/new');
  await button(page, 'Just the total').click();
  await page.getByLabel('What was it for?').fill('Dinner');
  await page.getByRole('textbox', { name: 'Amount' }).fill('45');
  await button(page, 'Next').click();
  for (const name of ['Anna', 'Bram']) {
    await page.getByLabel('Name', { exact: true }).fill(name);
    await button(page, 'Add').click();
  }
  await button(page, 'Share').click();
  await page.waitForURL(/[0-9a-f-]{36}$/);
  const bon = await page.request.get(`/api/bons${new URL(page.url()).pathname}`);

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`/b/${(await bon.json()).token}`);
  await button(page, 'Jordan').click(); // the owner's own phone, but now for Anna
  await button(page, 'Anna').click();
  await button(page, 'Next').click();
  await expect(page.getByRole('link', { name: 'Pay with Revolut' })).toHaveAttribute(
    'href',
    'https://revolut.me/example?currency=EUR&amount=1500&note=Anna%20-%20Dinner',
  );
  await button(page, 'Other ways to pay').click();
  await expect(page.getByText('NL91 ABNA 0417 1643 00')).toBeVisible();
  await expect(page.getByText('Check the name: J. Example')).toBeVisible();
  const reports: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('went-to-pay')) reports.push(req.url());
  });
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('denied');
        },
      },
    }),
  );
  await button(page, 'Copy IBAN').click();
  await expect(page.getByText('Couldn’t copy. Press and hold the text.')).toBeVisible();
  expect(reports).toEqual([]);
  await expect(button(page, 'I’ve paid')).toHaveCount(0);
  await page.evaluate(() => Reflect.deleteProperty(navigator, 'clipboard'));
  await button(page, 'Copy IBAN').click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('NL91ABNA0417164300');
  await expect(page.getByText('Now pay € 15.00 in your bank app.')).toBeVisible();
});

test('a PayID never changes what a bill cost', async ({ page, browser }) => {
  await page.goto('/new');
  await button(page, 'Paste').click();
  await page
    .getByLabel('Paste the receipt text')
    .fill('Example Cafe\n2 Flat White $9.00\n1 Smashed Avo $24.50\nBalance due $33.50');
  await button(page, 'Read receipt').click();
  await button(page, 'Next').click();
  await page.getByLabel('Name', { exact: true }).fill('Anna');
  await button(page, 'Add').click();
  await button(page, 'Next').click();
  await wayField(page).fill('0412 345 678');
  await expect(page.getByText('PayID only works in Australian dollars.')).toBeVisible();
  await expect(button(page, 'Share')).toBeDisabled();
  await button(page, 'It was in Australian dollars').click();
  await page.getByLabel('Name on the account').fill('J Example');
  await button(page, 'Share').click();
  await page.waitForURL(/[0-9a-f-]{36}$/);
  const bon = await page.request.get(`/api/bons${new URL(page.url()).pathname}`);

  const anna = await openAs(browser, `/b/${(await bon.json()).token}`, 'Anna');
  await button(anna, /Smashed Avo/).click();
  await anna.getByRole('button', { name: 'Pay', exact: true }).click();
  await button(anna, 'Looks right').click();
  await expect(anna.getByText(/· AUD$/)).toBeVisible();
  await expect(button(anna, 'Copy A$ 24.50')).toBeVisible();
  await expect(button(anna, 'Copy PayID')).toBeVisible();

  // Paid in dollars once, so that is where the next bill starts.
  await page.goto('/new');
  await button(page, 'Just the total').click();
  await expect(page.getByLabel('Currency')).toHaveCount(0);
  await expect(page.getByText('A$')).toBeVisible();
});

test('another currency is there after asking for it once', async ({ page, baseURL }) => {
  const revolut = { kind: 'link', value: 'https://revolut.me/example', name: '' };
  await page.request.put('/api/me', { data: { ways: [revolut] }, headers: { origin: baseURL! } });
  await page.goto('/');
  await button(page, 'Settings').click();
  await button(page, 'Use another currency').click();
  await page.getByRole('searchbox').fill('swiss');
  await button(page, /Swiss Franc/).click();
  await button(page, 'Just the total').click();
  await expect(page.getByLabel('Currency')).toHaveValue('CHF');
  await page.getByLabel('Currency').selectOption('EUR');
  await page.getByLabel('Currency').selectOption('CHF');
  await expect(page.getByLabel('Currency')).toHaveValue('CHF');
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
  await button(page, 'Add 2.00 for everyone').click();
  await button(page, 'Next').click();
  await page.getByLabel('Name', { exact: true }).fill('Anna');
  await button(page, 'Next').click();
  await wayField(page).fill('bunq.me/example');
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
  const link = anna.getByRole('link', { name: /^Pay with/ });
  await link.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await link.click();
  await button(anna, 'I’ve paid').click();
  await expect(anna.getByText('Jordan knows you paid')).toBeVisible();
  await expect(button(anna, 'I’ve paid')).toHaveCount(0);

  await page.reload();
  await expect(page.getByText('Says it’s paid')).toBeVisible();
  await button(page, /^Anna/).click();
  await button(page, 'Received').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await button(page, /^Tea/).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anna' }).click();
  await button(page, 'Save').click();
  // A new amount on the page that was still open: not paid yet.
  await expect(anna.getByRole('link', { name: /^Pay with/ })).toHaveAttribute(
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
      await button(page, 'Just the total').click();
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
  await button(page, 'Just the total').click();
  const title = page.getByLabel('What was it for?');
  await title.fill('Private dinner');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('bon:draft:first:new')))
    .toContain('Private dinner');
  draftScope = 'second';
  await page.reload();
  await button(page, 'Just the total').click();
  await expect(title).toHaveValue('');
  draftScope = 'first';
  await page.reload();
  await expect(title).toHaveValue('Private dinner');
});
