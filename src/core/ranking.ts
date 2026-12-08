import type { DetectedProduct, Offer } from './types';

export function totalCost(price: number, shipping: number | null, tax: number | null): number {
  return Math.round((price + (shipping ?? 0) + (tax ?? 0)) * 100) / 100;
}

/** Cheapest total first; offers known to be out of stock go last. */
export function sortOffers(offers: Offer[]): Offer[] {
  return [...offers].sort((a, b) => {
    const stock = Number(a.inStock === false) - Number(b.inStock === false);
    return stock !== 0 ? stock : a.totalCost - b.totalCost;
  });
}

export interface Savings {
  offer: Offer;
  /** Dollars saved against the current page; null if the page price is unknown. */
  amount: number | null;
  percent: number | null;
}

/** Best in-stock offer and how much it saves against the current page. */
export function bestSavings(product: DetectedProduct, offers: Offer[]): Savings | null {
  const best = sortOffers(offers).find((o) => o.inStock !== false);
  if (!best) return null;
  if (product.price === null) return { offer: best, amount: null, percent: null };
  const amount = Math.round((product.price - best.totalCost) * 100) / 100;
  return { offer: best, amount, percent: Math.round((amount / product.price) * 1000) / 10 };
}
