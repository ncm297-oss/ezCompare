import { emptyCandidate, type Candidate } from '../../detect/candidate';
import { cleanText, normalizeGtin, normalizeMpn, parsePrice } from '../../detect/identifiers';

// Amazon product pages usually have no JSON-LD or Open Graph product data, so
// detection falls back to page selectors (PLAN.md section 5, step 4).
// These selectors are the most likely part of detection to break.

const PRICE_SELECTORS = [
  '#corePrice_feature_div .a-price .a-offscreen',
  '#corePriceDisplay_desktop_feature_div .a-price .a-offscreen',
  '#apex_desktop .a-price .a-offscreen',
  '#priceblock_ourprice',
  '#priceblock_dealprice',
];

export function detectAmazon(doc: Document): Candidate | null {
  const title = cleanText(doc.querySelector('#productTitle')?.textContent);
  if (!title) return null;

  const c = emptyCandidate();
  c.title = title;
  c.brand = brandFromByline(doc.querySelector('#bylineInfo')?.textContent);
  for (const selector of PRICE_SELECTORS) {
    c.price = parsePrice(doc.querySelector(selector)?.textContent);
    if (c.price !== null) break;
  }
  // Amazon US pages show prices in USD without stating a currency code.
  const details = readDetails(doc);
  c.mpn = normalizeMpn(details.get('item model number') ?? details.get('model number'));
  c.gtin = normalizeGtin(details.get('upc') ?? details.get('ean') ?? details.get('gtin'));
  c.brand ??= cleanText(details.get('brand') ?? details.get('manufacturer'));
  const crumbs = doc.querySelectorAll('#wayfinding-breadcrumbs_feature_div li a');
  c.category = cleanText(crumbs[crumbs.length - 1]?.textContent);
  const img = doc.querySelector('#landingImage, #imgBlkFront');
  c.imageUrl = cleanText(img?.getAttribute('data-old-hires') || img?.getAttribute('src'));
  return c;
}

/** "Visit the Sony Store" or "Brand: Sony" -> "Sony". */
export function brandFromByline(raw: string | null | undefined): string | null {
  const text = cleanText(raw);
  if (!text) return null;
  const visit = text.match(/^Visit the (.+?) Store$/i);
  if (visit?.[1]) return visit[1];
  const label = text.match(/^Brand:\s*(.+)$/i);
  if (label?.[1]) return label[1];
  return text;
}

/** Product details: both the table layout and the bullet list layout. */
function readDetails(doc: Document): Map<string, string> {
  const details = new Map<string, string>();
  const add = (key: string | null | undefined, value: string | null | undefined) => {
    const k = cleanText(key?.replace(/[‎‏:]/g, ''))?.toLowerCase();
    const v = cleanText(value?.replace(/[‎‏]/g, ''));
    if (k && v && !details.has(k)) details.set(k, v);
  };
  for (const row of doc.querySelectorAll(
    '#productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr, #productOverview_feature_div tr',
  )) {
    add(
      row.querySelector('th, td:first-child')?.textContent,
      row.querySelector('td:last-child')?.textContent,
    );
  }
  for (const item of doc.querySelectorAll('#detailBullets_feature_div li .a-list-item')) {
    const spans = item.querySelectorAll('span');
    add(spans[0]?.textContent, spans[1]?.textContent);
  }
  return details;
}
