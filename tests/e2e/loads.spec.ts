import { expect, test } from './fixtures';

// PLAN.md phase 0 "done when": the content script logs "ezCompare loaded".
// The page is served locally through request routing; no live site is contacted.
test('content script runs on an https page', async ({ context }) => {
  await context.route('https://shop.example.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Fixture</title><h1>Fixture page</h1>',
    }),
  );
  const page = await context.newPage();
  const loaded = page.waitForEvent('console', {
    predicate: (msg) => msg.text() === 'ezCompare loaded',
    timeout: 15_000,
  });
  await page.goto('https://shop.example.test/product');
  await expect(loaded).resolves.toBeTruthy();
});

test('service worker starts', async ({ context }) => {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  expect(worker.url()).toMatch(/^chrome-extension:\/\/[a-p]{32}\/background\.js$/);
});
