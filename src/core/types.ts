// Shared types. See PLAN.md section 4.1.

export type StoreId = 'amazon' | 'walmart' | 'target' | 'bestbuy' | 'ebay' | 'costco';
export type Condition = 'new' | 'refurbished' | 'used';
export type Mode = 'same' | 'similar';

export interface DetectedProduct {
  /** null if the current site is not on the allowlist. */
  sourceStore: StoreId | null;
  url: string;
  title: string;
  brand: string | null;
  /** Normalized to GTIN-14, check digit verified. */
  gtin: string | null;
  /** Manufacturer part or model number. */
  mpn: string | null;
  category: string | null;
  /** USD. */
  price: number | null;
  imageUrl: string | null;
}

export interface Offer {
  store: StoreId;
  url: string;
  title: string;
  imageUrl: string | null;
  /** USD, item only. */
  price: number;
  /** 0 for free, null if unknown. */
  shipping: number | null;
  estimatedTax: number | null;
  /** price + (shipping ?? 0) + (estimatedTax ?? 0) */
  totalCost: number;
  /** ISO dates. */
  delivery: { earliest: string; latest: string } | null;
  condition: Condition;
  seller: { name: string; isRetailer: boolean; rating: number | null } | null;
  /** For example "Costco membership" or "Prime". */
  membershipRequired: string | null;
  inStock: boolean | null;
  rating: { stars: number; count: number } | null;
  matchType: 'exact' | 'similar';
  /** 0 to 1. */
  matchConfidence: number;
}

export type AdapterStatus = 'ok' | 'no_results' | 'blocked' | 'error' | 'timeout' | 'disabled';

export interface AdapterResult {
  store: StoreId;
  status: AdapterStatus;
  offers: Offer[];
  fetchedAt: number;
  /** Short human-readable reason for a non-ok status, shown in the popup footer. */
  message?: string;
  /** True when served from the cache. */
  cached?: boolean;
}

/** Outcome of one HTTP request made on an adapter's behalf. */
export interface FetchTextResult {
  status: number;
  url: string;
  text: string;
}

export interface SearchContext {
  zip: string | null;
  /**
   * Fetch a page with the user's cookies. Counts against the store's request
   * limits (PLAN.md section 6.4); throws RequestLimitError when a limit is hit.
   */
  fetchText(url: string, init?: { headers?: Record<string, string> }): Promise<FetchTextResult>;
  /** Run a registered parser on HTML in a DOM-capable context (PLAN.md section 6.3). */
  parse<T>(parserId: string, html: string, url: string): Promise<T>;
  signal: AbortSignal;
}

export interface StoreAdapter {
  id: StoreId;
  search(product: DetectedProduct, mode: Mode, ctx: SearchContext): Promise<AdapterResult>;
}
