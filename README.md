# ezCompare

A browser extension that checks other reputable US stores for the product you are viewing and shows price, shipping and delivery time in a small popup.

Status: phase 1 (product detection). The extension detects products on store pages and logs them to the page's developer console. It does not compare anything yet. See [PLAN.md](PLAN.md) for the full design and build phases.

## Requirements

- Node.js 22 or newer
- Chrome or Edge (Firefox support comes in a later phase)

## Setup

```bash
npm install
```

## Load the extension in Chrome or Edge

1. Run `npm run build`. The extension is written to `.output/chrome-mv3`.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the `.output/chrome-mv3` folder.
5. Open any `https` page and its developer console. You should see `ezCompare loaded`. On a product page you should also see `ezCompare product detected:` followed by what it found.

After rebuilding, click the reload icon on the extension's card.

For development with automatic reloading, run `npm run dev`. It opens a browser with the extension already loaded.

## Scripts

| Command             | What it does                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`       | Development build with reload, opens Chrome                                                 |
| `npm run build`     | Production build to `.output/chrome-mv3`                                                    |
| `npm run lint`      | ESLint and Prettier check                                                                   |
| `npm run format`    | Format all files with Prettier                                                              |
| `npm run typecheck` | TypeScript check                                                                            |
| `npm test`          | Unit tests (Vitest)                                                                         |
| `npm run test:e2e`  | Loads the built extension in Chromium and runs Playwright tests. Run `npm run build` first. |

Tests never contact live stores (PLAN.md section 11).

## Project layout

```
entrypoints/   extension entry points: background, content script, options page
src/core/      shared types and constants
src/detect/    product detection (JSON-LD, microdata, Open Graph) and its fixtures
src/adapters/  store allowlist and per-store code (Amazon detection fallback so far)
src/ui/        UI components
tests/e2e/     Playwright tests that load the built extension
```
