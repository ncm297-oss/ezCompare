# ezCompare build plan

A browser extension that, when you are looking at a product in an online store, checks other reputable US stores for the same or similar products and shows price, shipping, and delivery time in a small popup.

This plan is written so that a developer (or a coding model) can build from it without the original conversation. Read sections 1 to 4 before writing any code. Build in the order of section 9.

## 1. Decisions already made

Do not reopen these without asking the owner.

| Topic | Decision |
|---|---|
| Audience | Personal use first. Publishing to a store is a later phase. |
| Market | US only. USD, US zip codes, US stores. |
| Cost | No paid APIs. No backend server in version one. |
| Data source | The extension requests other stores' pages from the user's own browser and parses them (one adapter per store). eBay uses its free official API. |
| Trust model | Allowlist of known retailers. Not a blocklist of scam sites. |
| Sellers | Default to items sold by the retailer itself or by a highly rated seller. User can turn this off. |
| Ranking | By total cost (price + shipping + estimated tax), not sticker price. |
| Location | User enters a zip code once in settings. Optional "use my location" button fills it in. Stored locally only. |
| Popup behavior | A small pill on product pages. Expands on click. Auto-expands only when savings pass a user-set threshold. |
| Modes | "Same product" and "Similar products", switchable in the popup. |
| Monetization | None. No affiliate links. If this ever changes it must be disclosed and must never affect ranking. |
| Privacy | Runs only on detected product pages. No browsing history stored. No analytics. Nothing leaves the browser except requests to allowlisted stores and the eBay API. |

### Initial store allowlist

Amazon, Walmart, Target, Best Buy, eBay, Costco.

Second wave, after the first six work: Home Depot, Lowe's, Newegg, B&H Photo, Kohl's, Macy's, Wayfair, Chewy, REI.

## 2. Known risks the build must respect

1. **Store pages change.** Adapters will break every month or two. Every adapter must be tested against saved sample pages so breakage is obvious and cheap to fix.
2. **Bot detection.** Walmart is the most aggressive and may return a captcha page. Adapters must detect a block and report it as "blocked", never as "no results".
3. **Terms of service.** Reading store pages programmatically is a gray area. Keep request volume at human scale: see the limits in section 6.4. Revisit before any public release.
4. **Delivery estimates are best effort.** When a store does not expose an estimate, show "check site". Never guess.
5. **Never fabricate data.** If a field cannot be read, it is `null` and the UI says so.

## 3. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Extension framework | WXT (wxt.dev) | Manifest V3. Builds for Chrome, Edge, Firefox. Check current WXT docs before using its APIs; do not rely on memory. |
| Language | TypeScript, `strict: true` | |
| UI | Preact | Small bundle. Rendered inside a shadow root so store CSS cannot affect it. |
| Styling | Plain CSS inside the shadow root | No Tailwind, no CSS framework. |
| Validation | Zod | Validate every adapter result and every stored setting. |
| HTML parsing | `DOMParser` in an offscreen document (Chrome) or the background page (Firefox) | Service workers have no DOM. See section 6.3. |
| Unit tests | Vitest with `happy-dom` | |
| End to end tests | Playwright, loading the built extension in Chromium | Runs against local fixture pages, never live stores. |
| Lint and format | ESLint, Prettier | |
| Package manager | npm | |
| CI | GitHub Actions: lint, typecheck, unit tests, build | |

Target browsers: Chrome and Edge first. Firefox in phase 7.

## 4. Architecture

```
Store product page
  └─ content script
       ├─ detects the product (section 5)
       ├─ renders the pill and popup (section 7)
       └─ messages the background ──► background service worker
                                         ├─ orchestrator: fan out to adapters, cache, rank
                                         ├─ adapters: amazon, walmart, target, bestbuy, costco (page parsing)
                                         ├─ adapter: ebay (official API)
                                         ├─ rate limiter and cache
                                         └─ offscreen document for HTML parsing
Options page: zip code, store toggles, thresholds, eBay keys
```

### Directory layout

```
entrypoints/
  background.ts            orchestrator wiring, message handlers
  content.ts               product detection, mounts the UI
  offscreen/               HTML parsing host (Chrome)
  options/                 settings page
src/
  core/
    types.ts               shared types (section 4.1)
    orchestrator.ts        fan out, timeouts, merge, rank
    ranking.ts             total cost and sort
    cache.ts               TTL cache on extension storage
    rateLimit.ts           per-store limits and backoff
    settings.ts            Zod schema, defaults, load and save
    tax.ts                 estimated sales tax by zip (static table)
  detect/
    jsonld.ts              schema.org Product extraction
    meta.ts                Open Graph and microdata fallback
    identifiers.ts         GTIN, UPC, MPN normalization and checksum
    index.ts               detectProduct(document)
  adapters/
    types.ts               StoreAdapter interface
    registry.ts            the allowlist
    amazon/  walmart/  target/  bestbuy/  costco/  ebay/
      index.ts             the adapter
      parse.ts             pure functions: HTML or JSON in, Offer[] out
      fixtures/            saved sample pages
      parse.test.ts
  ui/
    Pill.tsx  Popup.tsx  OfferRow.tsx  ModeToggle.tsx  styles.css
tests/e2e/                 Playwright tests and local fixture site
```

### 4.1 Core types

```ts
type StoreId = 'amazon' | 'walmart' | 'target' | 'bestbuy' | 'ebay' | 'costco';
type Condition = 'new' | 'refurbished' | 'used';
type Mode = 'same' | 'similar';

interface DetectedProduct {
  sourceStore: StoreId | null;   // null if the current site is not on the allowlist
  url: string;
  title: string;
  brand: string | null;
  gtin: string | null;           // normalized to GTIN-14, checksum verified
  mpn: string | null;            // manufacturer part or model number
  category: string | null;
  price: number | null;          // USD
  imageUrl: string | null;
}

interface Offer {
  store: StoreId;
  url: string;
  title: string;
  imageUrl: string | null;
  price: number;                 // USD, item only
  shipping: number | null;       // 0 for free, null if unknown
  estimatedTax: number | null;
  totalCost: number;             // price + (shipping ?? 0) + (estimatedTax ?? 0)
  delivery: { earliest: string; latest: string } | null;  // ISO dates
  condition: Condition;
  seller: { name: string; isRetailer: boolean; rating: number | null } | null;
  membershipRequired: string | null;  // e.g. "Costco membership", "Prime"
  inStock: boolean | null;
  rating: { stars: number; count: number } | null;
  matchType: 'exact' | 'similar';
  matchConfidence: number;       // 0 to 1
}

type AdapterStatus = 'ok' | 'no_results' | 'blocked' | 'error' | 'timeout' | 'disabled';

interface AdapterResult {
  store: StoreId;
  status: AdapterStatus;
  offers: Offer[];
  fetchedAt: number;
}

interface StoreAdapter {
  id: StoreId;
  displayName: string;
  hostPatterns: string[];        // used for permissions and for detecting sourceStore
  search(product: DetectedProduct, mode: Mode, ctx: { zip: string | null }): Promise<AdapterResult>;
}
```

## 5. Product detection

Runs in the content script on page load and again after single page app navigations (listen for URL changes).

Order of sources, stop at the first that yields a title:

1. **JSON-LD.** Find `<script type="application/ld+json">` blocks, parse each, and look for `@type: "Product"` (also inside `@graph` arrays and inside arrays of types). Read `name`, `brand.name`, `gtin`, `gtin8`, `gtin12`, `gtin13`, `gtin14`, `mpn`, `sku`, `category`, `image`, and `offers.price` with `offers.priceCurrency`.
2. **Microdata.** Elements with `itemtype` ending in `schema.org/Product`.
3. **Open Graph.** `og:type` of `product`, `og:title`, `product:price:amount`.
4. **Per-store fallback selectors** for allowlisted stores whose pages lack the above (Amazon often does). Keep these in the store's adapter folder.

Rules:

- A page counts as a product page only if it yields a title and at least one of: a price, a GTIN, an MPN. Otherwise show nothing.
- Normalize GTINs: strip non-digits, left-pad to 14, verify the check digit, discard if invalid.
- Skip pages where the currency is present and is not USD.
- Detection is pure: `detectProduct(document): DetectedProduct | null`. Test it with fixtures.

## 6. Search and matching

### 6.1 Same product mode

For each enabled store other than the source store:

1. If a GTIN exists, search the store for the GTIN (as UPC, 12 digits where applicable).
2. If that returns nothing and an MPN exists, search for `brand + mpn`.
3. If that returns nothing, search for the cleaned title (brand + first 6 to 8 significant words, with color and size words kept).

Scoring each candidate (`matchConfidence`):

- Candidate GTIN equals source GTIN: 1.0
- Brand matches and MPN matches (case and punctuation insensitive): 0.9
- Brand matches and title token overlap (Jaccard on normalized tokens) is at least 0.6: the overlap value, capped at 0.8
- Otherwise: discard

Show only candidates with confidence of 0.6 or higher. Mark anything under 0.9 as "likely match" in the UI. Variant mismatch (size, color, capacity, pack count) is the most common false match: if the source and candidate titles contain different values for the same unit pattern (for example `128GB` vs `256GB`, `2-pack` vs `4-pack`), discard the candidate.

### 6.2 Similar products mode

1. Build a query from category plus the 3 to 5 most descriptive title tokens, without brand and model.
2. Take the top 5 results per store.
3. Drop results whose price is under 30% or over 300% of the source price.
4. Rank by total cost, with rating as a tie breaker. Set `matchType: 'similar'`.

Keep this simple in version one. No embeddings, no language model.

### 6.3 How adapters fetch

- Requests are made from the background context with `fetch(url, { credentials: 'include' })` so the user's existing store cookies apply. This is what makes delivery estimates reflect the user's saved address.
- Parse the response in a DOM-capable context: an offscreen document on Chrome, the background page on Firefox. Wrap this as one helper, `parseHtml(html): Document`.
- Prefer embedded JSON over CSS selectors. Many stores ship a JSON state blob in the HTML (for example a `__NEXT_DATA__` script tag). It changes less often than markup.
- `parse.ts` in each adapter is pure and takes a string. All network code lives in `index.ts`. This split is what makes fixture testing possible.
- Detect blocks: captcha markers, HTTP 403, 429, 503, or a redirect to a verification URL. Return `status: 'blocked'`.
- Per-adapter timeout: 8 seconds. A slow store must not hold up the others. The orchestrator returns results as each store finishes so the popup fills in progressively.

### 6.4 Request limits

These are hard requirements, not suggestions.

- At most 2 requests per store per lookup (one search, one product page for delivery details).
- At most 1 lookup in flight per store.
- At most 30 requests per store per hour. Beyond that, return cached results or `status: 'error'` with a "try later" message.
- After a `blocked` result, do not contact that store for 6 hours.
- Cache results by `(store, gtin or normalized title, mode, zip)` for 3 hours.
- Lookups start only when the user clicks the pill, or automatically when the detected price is at or above the "auto check" threshold in settings (default $25).

### 6.5 eBay adapter

Uses the official Browse API, not page parsing.

- Token: client credentials grant at `https://api.ebay.com/identity/v1/oauth2/token`, scope `https://api.ebay.com/oauth/api_scope`. Cache the token until it expires.
- Search: `GET https://api.ebay.com/buy/browse/v1/item_summary/search` with the `gtin` or `q` parameter, filter to US item location, Buy It Now only, and the selected conditions. Send the header `X-EBAY-C-MARKETPLACE-ID: EBAY_US`.
- Seller filter: feedback percentage of 98 or higher and feedback score of 500 or higher counts as "highly rated".
- The user pastes their own eBay client ID and secret into the options page. They are stored in local extension storage. If none are set, the adapter returns `status: 'disabled'` and the popup shows "Add eBay keys in settings".
- Verify endpoint details against eBay's current developer docs before implementing.

Storing a secret in the extension is acceptable only because this is a personal build. Before any public release this moves to a backend (section 10).

### 6.6 Total cost

- `shipping`: from the store. Free shipping thresholds count (for example free over $35) when the item price meets them.
- `estimatedTax`: `price * rate(zip)` using a bundled static table of combined state and average local rates keyed by state, derived from the zip prefix. Label it "est. tax" in the UI. If no zip is set, tax is `null` and is left out of the total, with a prompt to add a zip.
- Sort ascending by `totalCost`. Offers with `inStock === false` go to the bottom.
- Savings = source total cost minus best offer total cost. The pill shows savings only when it is positive.

## 7. User interface

All UI mounts in a shadow root attached to the page by the content script.

### Pill

- Bottom right corner, about 44 px tall. Draggable to any corner; position saved.
- States: idle ("Compare"), loading (spinner), found cheaper ("Save $12.40 at Target"), nothing cheaper ("Best price here"), error.
- A close button hides it for this site for the day. Per-site "never show here" lives in the popup menu.

### Popup

- About 360 px wide, max 480 px tall, scrolls inside.
- Header: source product thumbnail and title, mode toggle (Same | Similar), settings gear.
- Filter row: condition chips (New, Refurbished, Used), "Retailer or top sellers only" toggle.
- Offer rows, one per offer, sorted by total cost: store logo and name, title (in Similar mode), total cost in large type, breakdown line ("$189.99 + free shipping + est. tax $15.20"), delivery ("Arrives Thu, Dec 12" or "Check site"), badges (membership required, refurbished, likely match), savings versus current page.
- Clicking a row opens the store page in a new tab. The URL is the plain store URL with no tracking or affiliate parameters added.
- Footer: per-store status for stores with no offers ("Walmart: blocked, retry in 6h", "Costco: no match").
- The current page's own offer appears as a pinned reference row labeled "This page".

### Auto-expand

Expand the popup without a click only when savings are at least the user's threshold (default: the greater of 5% or $10). Otherwise only the pill changes.

### Options page

- Zip code, with a "use my location" button (browser geolocation, then a zip lookup from a bundled table; no external geocoding service).
- Store toggles for each allowlisted store.
- Auto check price threshold, auto expand savings threshold.
- Default mode, default conditions, seller filter default.
- eBay client ID and secret.
- "Clear cache" and "Clear all data" buttons.

### Accessibility

Keyboard reachable, visible focus, `aria-live` on result updates, respects `prefers-reduced-motion` and `prefers-color-scheme`.

## 8. Permissions

- `storage`, `offscreen` (Chrome), `geolocation` (optional, requested when the button is pressed).
- Host permissions for the allowlisted store domains and `api.ebay.com` only.
- The content script matches all `https` pages so that products on non-allowlisted stores can still be compared against the allowlist. It does nothing unless product detection succeeds. If this proves too broad, switch to `activeTab` with a toolbar click for non-allowlisted sites.

## 9. Build phases

Each phase ends with passing lint, typecheck, unit tests, and build. Do not start a phase before the previous one meets its "done when".

### Phase 0: scaffold

- Initialize WXT with TypeScript and Preact. Add ESLint, Prettier, Vitest, Playwright, Zod.
- npm scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`.
- GitHub Actions workflow running lint, typecheck, test, build.
- README with how to load the unpacked extension.
- **Done when:** `npm run build` produces a loadable extension that logs "ezCompare loaded" on any page, and CI is green.

### Phase 1: product detection

- Implement section 5 with fixtures from the six stores plus two non-allowlisted stores.
- **Done when:** unit tests cover JSON-LD, `@graph`, microdata, Open Graph, invalid GTIN, non-product pages, and non-USD pages; the content script logs the detected product on real pages.

### Phase 2: core and first two adapters

- Core types, settings, cache, rate limiter, orchestrator, ranking.
- Adapters for Best Buy and Target, same product mode only.
- Minimal pill and popup showing a plain list.
- **Done when:** on a Best Buy product page the popup shows a Target offer for the same item (and the reverse), with fixtures and unit tests for both parsers, including a "blocked" fixture.

### Phase 3: remaining adapters

- Amazon, Walmart, Costco (page parsing), eBay (API).
- **Done when:** all six adapters have fixture tests for results, no results, and blocked; orchestrator tests cover timeout and partial failure.

### Phase 4: total cost, delivery, sellers

- Zip code setting, tax estimate, shipping thresholds, delivery estimates, seller filter, membership badges, condition filter.
- **Done when:** ranking tests cover shipping thresholds, missing shipping, missing zip, and out of stock ordering; the popup matches section 7.

### Phase 5: similar mode

- Implement section 6.2 and the mode toggle.
- **Done when:** unit tests cover query building and the price band filter; toggling modes in the popup re-queries using the cache where possible.

### Phase 6: polish and end to end tests

- Full options page, auto-expand logic, per-site hide, accessibility pass, dark mode.
- Playwright tests that load the built extension and run against a local fixture site that imitates two stores.
- **Done when:** e2e tests pass in CI and a manual check on all six live stores is recorded in the README.

### Phase 7: later additions

In priority order. Each is independent.

1. **Price history for viewed items.** Record `(gtin or url, store, price, date)` locally each time a product is seen. Show a small sparkline and "lowest seen" in the popup.
2. **Good price indicator.** Compare the current price to the local history and to the spread across stores.
3. **Saved items and price drop alerts.** A watch list re-checked at most once a day while the browser is open, using `chrome.alarms`, with a browser notification on a drop. Respect the limits in section 6.4.
4. **Firefox build.**
5. **Second wave of stores.**
6. **Coupon codes.** Needs a separate data source. Research before building.

## 10. Before any public release

Not part of the personal build. Listed so early choices do not block it.

- Move data fetching for at least some stores to official or paid APIs, behind a small backend (for example Cloudflare Workers) that holds keys. The `StoreAdapter` interface is the seam: a backend adapter replaces a page-parsing adapter without UI changes.
- Remove the eBay secret from the extension.
- Legal review of each store's terms.
- Privacy policy, store listing, permission justifications.
- Narrow the content script match pattern if store review requires it.

## 11. Testing rules

- Parsers are tested only against fixtures. Unit tests and CI never contact live stores.
- Each adapter folder has at least three fixtures: results, no results, blocked.
- When an adapter breaks: save the new page as a fixture, write the failing test, then fix the parser.
- Fixtures must be scrubbed of personal data (names, addresses, account IDs, session tokens) before being committed.
- A manual script `npm run check:live -- <store> <gtin>` may contact one live store once, for debugging. It is never run in CI.

## 12. Cloud environment for development

To be set up once the phase 0 scaffold exists and its install and build steps have been verified.

- **Setup script:** `npm ci` in the repo, guarded so it is skipped when the repo is absent. Playwright's Chromium is already present in the cloud container; do not install another.
- **Network:** package registries (on by default). Store domains and `api.ebay.com` only if live adapter debugging from the cloud is wanted; fixture-based development needs none of them.
- **Secrets:** an eBay API credential for `api.ebay.com`, only if live eBay calls are made from the cloud.
- **Variables:** none needed.
