import fs from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Serves synthetic fixture pages at store-like URLs through request routing.
// No live site is contacted (PLAN.md section 11).
const fixturesDir = path.resolve(import.meta.dirname, '../../src/detect/fixtures');
const PREFIX = 'ezCompare product detected: ';

async function serve(context: BrowserContext, url: string, file: string) {
  await context.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: fs.readFileSync(path.join(fixturesDir, file), 'utf8'),
    }),
  );
}

function nextDetection(page: Page) {
  return page
    .waitForEvent('console', { predicate: (m) => m.text().startsWith(PREFIX), timeout: 15_000 })
    .then((m) => JSON.parse(m.text().slice(PREFIX.length)));
}

test('detects a product on an allowlisted store page', async ({ context }) => {
  const url = 'https://www.bestbuy.com/site/6500001.p';
  await serve(context, url, 'bestbuy.synthetic.html');
  const page = await context.newPage();
  const detected = nextDetection(page);
  await page.goto(url);
  expect(await detected).toMatchObject({
    sourceStore: 'bestbuy',
    gtin: '00027242044739',
    price: 399.99,
  });
});

test('detects a product on a store that is not on the allowlist', async ({ context }) => {
  const url = 'https://examplegear.test/products/trail-runner-2';
  await serve(context, url, 'shopify-store.synthetic.html');
  const page = await context.newPage();
  const detected = nextDetection(page);
  await page.goto(url);
  expect(await detected).toMatchObject({
    sourceStore: null,
    title: 'Trail Runner 2 Water Bottle 24oz',
  });
});

test('logs nothing on a page that is not a product', async ({ context }) => {
  const url = 'https://examplegear.test/';
  await serve(context, url, 'non-product.synthetic.html');
  const page = await context.newPage();
  const messages: string[] = [];
  page.on('console', (m) => messages.push(m.text()));
  await page.goto(url);
  await page.waitForTimeout(4500); // past the last retry
  expect(messages).toContain('ezCompare loaded');
  expect(messages.filter((m) => m.startsWith(PREFIX))).toEqual([]);
});

test('detects again after a single page app navigation', async ({ context }) => {
  const url = 'https://www.target.com/p/-/A-90000001';
  await serve(context, url, 'target.synthetic.html');
  const page = await context.newPage();
  const first = nextDetection(page);
  await page.goto(url);
  expect(await first).toMatchObject({ mpn: 'AF101' });

  const second = nextDetection(page);
  await page.evaluate(() => {
    const ld = document.querySelector('script[type="application/ld+json"]');
    if (ld) {
      ld.textContent = JSON.stringify({
        '@type': 'Product',
        name: 'Ninja Air Fryer 6qt',
        mpn: 'AF161',
        offers: { price: '119.99', priceCurrency: 'USD' },
      });
    }
    history.pushState(null, '', '/p/-/A-90000002');
  });
  expect(await second).toMatchObject({
    url: 'https://www.target.com/p/-/A-90000002',
    title: 'Ninja Air Fryer 6qt',
    mpn: 'AF161',
  });
});
