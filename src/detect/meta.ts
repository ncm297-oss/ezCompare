import { emptyCandidate, type Candidate } from './candidate';
import { cleanText, normalizeGtin, normalizeMpn, parsePrice } from './identifiers';
import { currencyOf } from './jsonld';

/** schema.org Product expressed as microdata (itemscope / itemprop). */
export function extractMicrodata(doc: Document): Candidate | null {
  const scope = [...doc.querySelectorAll('[itemscope][itemtype]')].find((el) =>
    (el.getAttribute('itemtype') ?? '').split(/\s+/).some((t) => /schema\.org\/Product$/i.test(t)),
  );
  if (!scope) return null;

  const c = emptyCandidate();
  c.title = cleanText(propValue(scope, 'name'));
  const brand = propElement(scope, 'brand');
  c.brand = brand?.hasAttribute('itemscope')
    ? cleanText(propValue(brand, 'name'))
    : cleanText(propValue(scope, 'brand'));
  for (const key of ['gtin14', 'gtin13', 'gtin12', 'gtin8', 'gtin']) {
    c.gtin = normalizeGtin(propValue(scope, key));
    if (c.gtin) break;
  }
  c.mpn = normalizeMpn(propValue(scope, 'mpn'));
  c.category = cleanText(propValue(scope, 'category'));
  c.imageUrl = cleanText(propValue(scope, 'image'));
  const offer = propElement(scope, 'offers');
  if (offer) {
    c.price = parsePrice(propValue(offer, 'price') ?? propValue(offer, 'lowPrice'));
    c.currency = currencyOf(propValue(offer, 'priceCurrency'));
  }
  return c.title ? c : null;
}

/** Open Graph and Facebook product meta tags. */
export function extractOpenGraph(doc: Document): Candidate | null {
  const meta = (name: string): string | null => {
    const el = doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
    return cleanText(el?.getAttribute('content'));
  };
  const type = meta('og:type')?.toLowerCase();
  if (type !== 'product' && type !== 'og:product' && type !== 'product.item') return null;

  const c = emptyCandidate();
  c.title = meta('og:title');
  c.brand = meta('product:brand') ?? meta('og:brand');
  c.gtin = normalizeGtin(meta('product:gtin') ?? meta('product:upc') ?? meta('product:ean'));
  c.mpn = normalizeMpn(meta('product:mfr_part_no'));
  c.category = meta('product:category');
  c.imageUrl = meta('og:image');
  c.price = parsePrice(meta('product:price:amount') ?? meta('og:price:amount'));
  c.currency = currencyOf(meta('product:price:currency') ?? meta('og:price:currency'));
  return c.title ? c : null;
}

/** The element carrying itemprop=name that belongs to this scope, not a nested one. */
function propElement(scope: Element, name: string): Element | null {
  for (const el of scope.querySelectorAll(`[itemprop~="${name}"]`)) {
    const owner = el.parentElement?.closest('[itemscope]');
    if (owner === scope) return el;
  }
  return null;
}

function propValue(scope: Element, name: string): string | null {
  const el = propElement(scope, name);
  if (!el) return null;
  if (el.hasAttribute('content')) return el.getAttribute('content');
  switch (el.tagName) {
    case 'A':
    case 'LINK':
      return el.getAttribute('href');
    case 'IMG':
      return el.getAttribute('src');
    case 'DATA':
    case 'METER':
      return el.getAttribute('value');
    case 'TIME':
      return el.getAttribute('datetime');
    default:
      return el.textContent;
  }
}
