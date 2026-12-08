import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from './fixtures';

// Full flow in the real extension: detection, pill, background comparison, popup.
// Pages are served through request routing; no live site is contacted.
const fixturesDir = path.resolve(import.meta.dirname, '../../src/detect/fixtures');

test('shows the pill and popup on a product page', async ({ context }) => {
  const url = 'https://www.bestbuy.com/site/6500001.p';
  const html = fs
    .readFileSync(path.join(fixturesDir, 'bestbuy.synthetic.html'), 'utf8')
    // Hostile page styles must not reach the extension's UI inside its shadow root.
    .replace(
      '</head>',
      '<style>button { display: none !important } * { color: red }</style></head>',
    );
  await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: html }));
  // Any request to a store would be a bug while no adapter is implemented.
  const storeRequests: string[] = [];
  context.on('request', (req) => {
    if (req.url() !== url && !req.url().startsWith('chrome-extension://'))
      storeRequests.push(req.url());
  });

  const page = await context.newPage();
  await page.goto(url);

  // $399.99 is above the $25 auto-check threshold, so the lookup starts on its own.
  const pill = page
    .locator('ezcompare-ui')
    .getByRole('button', { name: /offers|Save|Best price|stores/ });
  await expect(pill).toHaveText('No stores to check yet', { timeout: 15_000 });
  await expect(pill).toBeVisible();

  await pill.click();
  const popup = page.getByRole('region', { name: 'ezCompare price comparison' });
  await expect(popup).toBeVisible();
  await expect(popup).toContainText(
    'Sony - WH-1000XM6 Wireless Noise Canceling Headphones - Black',
  );
  await expect(popup).toContainText('This page$399.99');
  await expect(popup).toContainText('None of the other stores can be checked yet.');
  for (const store of ['Amazon', 'Walmart', 'Target', 'eBay', 'Costco']) {
    await expect(popup).toContainText(`${store}: Not supported yet`);
  }
  await expect(popup).not.toContainText('Best Buy:'); // the store the user is on is skipped

  await popup.getByRole('button', { name: 'Close' }).click();
  await expect(popup).toBeHidden();
  await page
    .locator('ezcompare-ui')
    .getByRole('button', { name: 'Hide ezCompare on this page' })
    .click();
  await expect(pill).toBeHidden();
  expect(storeRequests.filter((u) => !u.startsWith('https://pisces.bbystatic.com/'))).toEqual([]);
});

test('shows nothing on a page that is not a product', async ({ context }) => {
  const url = 'https://examplegear.test/';
  await context.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: fs.readFileSync(path.join(fixturesDir, 'non-product.synthetic.html'), 'utf8'),
    }),
  );
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForTimeout(4500); // past the last detection retry
  await expect(page.locator('ezcompare-ui')).toHaveCount(0);
});
