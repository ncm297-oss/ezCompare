import type { StoreId } from '../core/types';

export interface StoreInfo {
  id: StoreId;
  displayName: string;
  /** Registrable domains. A hostname matches if it equals one or is a subdomain of one. */
  domains: string[];
}

// PLAN.md section 1: initial allowlist. Adapters are attached in phase 2 and 3.
export const STORES: readonly StoreInfo[] = [
  { id: 'amazon', displayName: 'Amazon', domains: ['amazon.com'] },
  { id: 'walmart', displayName: 'Walmart', domains: ['walmart.com'] },
  { id: 'target', displayName: 'Target', domains: ['target.com'] },
  { id: 'bestbuy', displayName: 'Best Buy', domains: ['bestbuy.com'] },
  { id: 'ebay', displayName: 'eBay', domains: ['ebay.com'] },
  { id: 'costco', displayName: 'Costco', domains: ['costco.com'] },
];

export function storeForHostname(hostname: string): StoreId | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  for (const store of STORES) {
    if (store.domains.some((d) => host === d || host.endsWith(`.${d}`))) return store.id;
  }
  return null;
}
