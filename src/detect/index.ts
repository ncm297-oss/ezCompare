import { detectAmazon } from '../adapters/amazon/detect';
import { storeForHostname } from '../adapters/registry';
import type { DetectedProduct, StoreId } from '../core/types';
import type { Candidate } from './candidate';
import { extractJsonLd } from './jsonld';
import { extractMicrodata, extractOpenGraph } from './meta';

const STORE_FALLBACKS: Partial<Record<StoreId, (doc: Document) => Candidate | null>> = {
  amazon: detectAmazon,
};

/**
 * Detect the product on a page. Pure: reads the document, changes nothing.
 * See PLAN.md section 5.
 *
 * Sources are tried in order: JSON-LD, microdata, Open Graph, then per-store
 * selectors. The first source with a title is the primary one; fields it lacks
 * are filled from later sources.
 */
export function detectProduct(
  doc: Document,
  url: string = doc.location.href,
): DetectedProduct | null {
  let sourceStore: StoreId | null;
  try {
    sourceStore = storeForHostname(new URL(url).hostname);
  } catch {
    return null;
  }

  const fallback = sourceStore ? STORE_FALLBACKS[sourceStore] : undefined;
  const candidates = [
    safe(() => extractJsonLd(doc)),
    safe(() => extractMicrodata(doc)),
    safe(() => extractOpenGraph(doc)),
    fallback ? safe(() => fallback(doc)) : null,
  ].filter((c): c is Candidate => c !== null && c.title !== null);

  const primary = candidates[0];
  if (!primary) return null;
  const merged: Candidate = { ...primary };
  for (const other of candidates.slice(1)) {
    for (const key of Object.keys(merged) as (keyof Candidate)[]) {
      if (merged[key] === null && other[key] !== null) {
        (merged as Record<keyof Candidate, unknown>)[key] = other[key];
      }
    }
  }

  // US only (PLAN.md section 1).
  if (merged.currency !== null && merged.currency !== 'USD') return null;
  // A product page needs a title and at least one of price, GTIN or MPN.
  if (merged.price === null && merged.gtin === null && merged.mpn === null) return null;

  return {
    sourceStore,
    url,
    title: merged.title as string,
    brand: merged.brand,
    gtin: merged.gtin,
    mpn: merged.mpn,
    category: merged.category,
    price: merged.price,
    imageUrl: absoluteUrl(merged.imageUrl, url),
  };
}

function safe<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

function absoluteUrl(value: string | null, base: string): string | null {
  if (!value) return null;
  try {
    const resolved = new URL(value, base);
    return resolved.protocol === 'https:' || resolved.protocol === 'http:' ? resolved.href : null;
  } catch {
    return null;
  }
}
