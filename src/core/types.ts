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
