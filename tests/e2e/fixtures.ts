import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { test as base, chromium, type BrowserContext } from '@playwright/test';

const extensionPath = path.resolve(import.meta.dirname, '../../.output/chrome-mv3');

// Loads the built extension into a persistent Chromium profile.
export const test = base.extend<{ context: BrowserContext }>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    if (!fs.existsSync(path.join(extensionPath, 'manifest.json'))) {
      throw new Error('Build the extension first: npm run build');
    }
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezcompare-e2e-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
    });
    await use(context);
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  },
});

export const expect = test.expect;
