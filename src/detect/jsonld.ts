import { emptyCandidate, type Candidate } from './candidate';
import { cleanText, normalizeGtin, normalizeMpn, parsePrice } from './identifiers';

type Json = Record<string, unknown>;

const GTIN_KEYS = ['gtin14', 'gtin13', 'gtin12', 'gtin8', 'gtin', 'isbn'] as const;

/** Find the first schema.org Product in the page's JSON-LD blocks. */
export function extractJsonLd(doc: Document): Candidate | null {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown;
    try {
      data = JSON.parse(script.textContent ?? '');
    } catch {
      continue; // Malformed blocks are common; skip them.
    }
    const product = findProduct(data, 0);
    if (product) return toCandidate(product);
  }
  return null;
}

function findProduct(node: unknown, depth: number): Json | null {
  if (depth > 6 || node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findProduct(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Json;
  if (hasType(obj, 'Product') && cleanText(obj.name)) return obj;
  if ('@graph' in obj) return findProduct(obj['@graph'], depth + 1);
  // A page-level wrapper such as WebPage.mainEntity or ItemPage.mainEntity.
  if ('mainEntity' in obj) return findProduct(obj.mainEntity, depth + 1);
  return null;
}

function hasType(obj: Json, type: string): boolean {
  const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
  return types.some(
    (t) =>
      typeof t === 'string' && (t === type || t.endsWith(`/${type}`) || t.endsWith(`:${type}`)),
  );
}

function toCandidate(p: Json): Candidate {
  const c = emptyCandidate();
  c.title = cleanText(p.name);
  c.brand = nameOf(p.brand) ?? nameOf(p.manufacturer);
  for (const key of GTIN_KEYS) {
    c.gtin = normalizeGtin(p[key]);
    if (c.gtin) break;
  }
  c.mpn = normalizeMpn(p.mpn) ?? normalizeMpn(p.model && nameOf(p.model));
  c.category = categoryOf(p.category);
  c.imageUrl = imageOf(p.image);
  const offer = firstOffer(p.offers);
  if (offer) {
    c.price = parsePrice(offer.price) ?? parsePrice(offer.lowPrice) ?? priceSpecPrice(offer);
    c.currency = currencyOf(offer.priceCurrency) ?? currencyOf(specOf(offer)?.priceCurrency);
    // Some stores put the GTIN on the offer instead of the product.
    if (!c.gtin) {
      for (const key of GTIN_KEYS) {
        c.gtin = normalizeGtin(offer[key]);
        if (c.gtin) break;
      }
    }
  }
  return c;
}

function nameOf(value: unknown): string | null {
  if (typeof value === 'string') return cleanText(value);
  if (Array.isArray(value)) return nameOf(value[0]);
  if (value && typeof value === 'object') return cleanText((value as Json).name);
  return null;
}

function categoryOf(value: unknown): string | null {
  if (Array.isArray(value)) return categoryOf(value[value.length - 1]);
  const text = nameOf(value);
  if (!text) return null;
  // "Electronics > Audio > Headphones" style paths: keep the most specific part.
  const parts = text.split(/\s*[>/|]\s*/).filter(Boolean);
  return parts[parts.length - 1] ?? null;
}

function imageOf(value: unknown): string | null {
  if (typeof value === 'string') return cleanText(value);
  if (Array.isArray(value)) return imageOf(value[0]);
  if (value && typeof value === 'object') {
    const obj = value as Json;
    return cleanText(obj.url) ?? cleanText(obj.contentUrl);
  }
  return null;
}

function firstOffer(value: unknown): Json | null {
  if (Array.isArray(value)) return firstOffer(value[0]);
  if (!value || typeof value !== 'object') return null;
  const obj = value as Json;
  // AggregateOffer may nest individual offers; prefer its own price fields if present.
  if (hasType(obj, 'AggregateOffer') && obj.price === undefined && obj.lowPrice === undefined) {
    return firstOffer(obj.offers) ?? obj;
  }
  return obj;
}

function specOf(offer: Json): Json | null {
  const spec = Array.isArray(offer.priceSpecification)
    ? offer.priceSpecification[0]
    : offer.priceSpecification;
  return spec && typeof spec === 'object' ? (spec as Json) : null;
}

function priceSpecPrice(offer: Json): number | null {
  return parsePrice(specOf(offer)?.price);
}

export function currencyOf(value: unknown): string | null {
  const text = cleanText(value);
  return text && /^[a-z]{3}$/i.test(text) ? text.toUpperCase() : null;
}
