# Detection fixtures

These pages are **synthetic**: written by hand to mimic how each store marks up
product pages, not saved from the live sites. The cloud environment used to
build phase 1 could not reach store sites. Product names, prices, barcodes and
IDs are made up; barcodes have valid check digits.

When a store's real markup differs, or detection breaks on a live page
(PLAN.md section 11):

1. Save the real page (browser "Save page as", HTML only).
2. Scrub personal data: names, addresses, account IDs, session tokens, cart
   contents, and any `<script>` blobs that hold them.
3. Add it here as `<store>.real.html` and add a test case in
   `../detect.test.ts`.
4. Fix the extractor until the test passes.

| File                           | Mimics                                       | Detection source                            |
| ------------------------------ | -------------------------------------------- | ------------------------------------------- |
| `amazon.synthetic.html`        | Amazon                                       | Store fallback selectors                    |
| `walmart.synthetic.html`       | Walmart                                      | JSON-LD, single object                      |
| `target.synthetic.html`        | Target                                       | JSON-LD `@graph`                            |
| `bestbuy.synthetic.html`       | Best Buy                                     | JSON-LD array, `priceSpecification`         |
| `ebay.synthetic.html`          | eBay                                         | JSON-LD, `@type` array                      |
| `costco.synthetic.html`        | Costco                                       | Microdata                                   |
| `shopify-store.synthetic.html` | A store not on the allowlist (Shopify-style) | JSON-LD, GTIN on the offer, plus Open Graph |
| `og-only-store.synthetic.html` | A store not on the allowlist                 | Open Graph only                             |
| `non-product.synthetic.html`   | A store home page                            | None (not a product page)                   |
| `cad-store.synthetic.html`     | A Canadian store                             | JSON-LD in CAD (rejected)                   |
