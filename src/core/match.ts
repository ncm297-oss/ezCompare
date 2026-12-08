import { gtinToUpc } from '../detect/identifiers';
import type { DetectedProduct } from './types';

// PLAN.md section 6.1: same product matching.

export const MIN_CONFIDENCE = 0.6;
export const LIKELY_MATCH_BELOW = 0.9;

export interface MatchCandidate {
  title: string;
  brand: string | null;
  gtin: string | null;
  mpn: string | null;
}

const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'the',
  'with',
  'for',
  'of',
  'in',
  'on',
  'to',
  'by',
  'new',
]);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, ' ')
    .split(' ')
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t !== '' && !STOPWORDS.has(t));
}

export function jaccard(a: string[], b: string[]): number {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size === 0 && sb.size === 0) return 0;
  let shared = 0;
  for (const t of sa) if (sb.has(t)) shared++;
  return shared / (sa.size + sb.size - shared);
}

export function normalizeCode(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function brandMatches(source: MatchCandidate, candidate: MatchCandidate): boolean {
  const a = source.brand ? normalizeCode(source.brand) : null;
  const b = candidate.brand ? normalizeCode(candidate.brand) : null;
  if (a && b) return a === b || a.startsWith(b) || b.startsWith(a);
  // One side lacks a brand: accept if the known brand starts the other title.
  const known = source.brand ?? candidate.brand;
  const otherTitle = a ? candidate.title : source.title;
  if (!known) return false;
  return normalizeCode(otherTitle).startsWith(normalizeCode(known));
}

// Variant attributes: when both titles state one, the values must agree.
const UNIT_ALIASES: Record<string, string> = {
  gb: 'gb',
  tb: 'tb',
  mb: 'mb',
  oz: 'oz',
  floz: 'oz',
  qt: 'qt',
  quart: 'qt',
  quarts: 'qt',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  in: 'in',
  inch: 'in',
  inches: 'in',
  '"': 'in',
  mm: 'mm',
  cm: 'cm',
  ml: 'ml',
  l: 'l',
  liter: 'l',
  liters: 'l',
  w: 'w',
  watt: 'w',
  watts: 'w',
  mah: 'mah',
  pack: 'pack',
  pk: 'pack',
  count: 'count',
  ct: 'count',
  piece: 'piece',
  pieces: 'piece',
  pc: 'piece',
  pcs: 'piece',
};
const UNIT_PATTERN = new RegExp(
  `(\\d+(?:\\.\\d+)?)\\s*-?\\s*(${Object.keys(UNIT_ALIASES)
    .sort((a, b) => b.length - a.length)
    .join('|')})(?![a-z])`,
  'gi',
);
const PACK_OF = /pack of (\d+)/gi;
const COLORS = new Set([
  'black',
  'white',
  'silver',
  'gray',
  'grey',
  'gold',
  'blue',
  'navy',
  'red',
  'green',
  'pink',
  'purple',
  'yellow',
  'orange',
  'brown',
  'beige',
  'graphite',
  'midnight',
  'starlight',
  'rose',
]);

export function variantAttributes(title: string): Map<string, Set<string>> {
  const attrs = new Map<string, Set<string>>();
  const add = (unit: string, value: string) => {
    if (!attrs.has(unit)) attrs.set(unit, new Set());
    attrs.get(unit)?.add(value);
  };
  const text = title.toLowerCase().replace(/fl\.?\s*oz/g, 'floz');
  for (const m of text.matchAll(UNIT_PATTERN)) {
    const unit = UNIT_ALIASES[m[2] ?? ''];
    if (unit && m[1]) add(unit, String(Number(m[1])));
  }
  for (const m of text.matchAll(PACK_OF)) if (m[1]) add('pack', String(Number(m[1])));
  for (const t of tokens(title)) {
    if (COLORS.has(t)) add('color', t === 'grey' ? 'gray' : t);
  }
  return attrs;
}

export function variantsConflict(a: string, b: string): boolean {
  const va = variantAttributes(a);
  const vb = variantAttributes(b);
  for (const [unit, values] of va) {
    const other = vb.get(unit);
    if (!other) continue;
    if (![...values].some((v) => other.has(v))) return true;
  }
  return false;
}

/** Confidence that a candidate is the same product, or null to discard it. */
export function scoreMatch(source: MatchCandidate, candidate: MatchCandidate): number | null {
  if (source.gtin && candidate.gtin) {
    if (source.gtin === candidate.gtin) return 1;
  }
  if (variantsConflict(source.title, candidate.title)) return null;
  if (!brandMatches(source, candidate)) return null;
  if (source.mpn && candidate.mpn && normalizeCode(source.mpn) === normalizeCode(candidate.mpn)) {
    return 0.9;
  }
  const overlap = jaccard(tokens(source.title), tokens(candidate.title));
  if (overlap >= MIN_CONFIDENCE) return Math.min(Math.round(overlap * 100) / 100, 0.8);
  return null;
}

export type SameQuery = { kind: 'gtin' | 'mpn' | 'title'; query: string };

/** Searches to try in order for same product mode. */
export function sameProductQueries(product: DetectedProduct): SameQuery[] {
  const queries: SameQuery[] = [];
  if (product.gtin) {
    queries.push({
      kind: 'gtin',
      query: gtinToUpc(product.gtin) ?? product.gtin.replace(/^0/, ''),
    });
  }
  if (product.mpn) {
    queries.push({ kind: 'mpn', query: [product.brand, product.mpn].filter(Boolean).join(' ') });
  }
  queries.push({ kind: 'title', query: titleQuery(product) });
  return queries;
}

/** Brand plus the first 8 significant title words, keeping size and color words. */
export function titleQuery(product: Pick<DetectedProduct, 'title' | 'brand'>): string {
  const words = product.title
    .replace(/[(),|:;]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w !== '' && w !== '-' && !STOPWORDS.has(w.toLowerCase()));
  const brand = product.brand?.trim();
  const rest = brand && words[0]?.toLowerCase() === brand.toLowerCase() ? words.slice(1) : words;
  return [brand, ...rest.slice(0, 8)].filter(Boolean).join(' ');
}
