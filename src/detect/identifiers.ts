const GTIN_LENGTHS = new Set([8, 12, 13, 14]);

/**
 * Normalize a GTIN-8, UPC-A (GTIN-12), EAN-13 or GTIN-14 to 14 digits.
 * Returns null if the length is wrong or the check digit does not match.
 */
export function normalizeGtin(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!GTIN_LENGTHS.has(digits.length)) return null;
  const gtin = digits.padStart(14, '0');
  if (/^0+$/.test(gtin)) return null;
  return gtinCheckDigit(gtin.slice(0, 13)) === Number(gtin[13]) ? gtin : null;
}

/** Check digit for the first 13 digits of a GTIN-14. */
export function gtinCheckDigit(first13: string): number {
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(first13[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

/** The 12-digit UPC form of a GTIN-14, or null if it has no UPC form. */
export function gtinToUpc(gtin14: string): string | null {
  return gtin14.startsWith('00') ? gtin14.slice(2) : null;
}

/** Trim and collapse whitespace in a model or part number. */
export function normalizeMpn(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const mpn = String(raw).replace(/\s+/g, ' ').trim();
  if (mpn === '' || /^(n\/?a|none|null|undefined|does not apply)$/i.test(mpn)) return null;
  return mpn;
}

/** Parse a US price such as 1299.99, "1,299.99" or "$1,299.99". */
export function parsePrice(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? round2(raw) : null;
  if (typeof raw !== 'string') return null;
  const match = raw.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) && value > 0 ? round2(value) : null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Collapse whitespace and trim; null for empty. */
export function cleanText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  return text === '' ? null : text;
}
