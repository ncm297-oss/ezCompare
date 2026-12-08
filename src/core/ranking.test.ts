import { describe, expect, it } from 'vitest';
import { bestSavings, sortOffers, totalCost } from './ranking';
import type { DetectedProduct, Offer } from './types';

function offer(store: Offer['store'], cost: number, inStock: boolean | null = true): Offer {
  return {
    store,
    url: `https://${store}.example/p`,
    title: 'x',
    imageUrl: null,
    price: cost,
    shipping: 0,
    estimatedTax: null,
    totalCost: cost,
    delivery: null,
    condition: 'new',
    seller: null,
    membershipRequired: null,
    inStock,
    rating: null,
    matchType: 'exact',
    matchConfidence: 1,
  };
}

const product = { price: 100 } as DetectedProduct;

describe('ranking', () => {
  it('adds up total cost', () => {
    expect(totalCost(19.99, 5.99, null)).toBe(25.98);
    expect(totalCost(10, null, 0.8)).toBe(10.8);
  });

  it('sorts by total cost with out of stock last', () => {
    const sorted = sortOffers([
      offer('target', 50, false),
      offer('ebay', 90),
      offer('amazon', 70, null),
    ]);
    expect(sorted.map((o) => o.store)).toEqual(['amazon', 'ebay', 'target']);
  });

  it('computes savings against the current page', () => {
    expect(bestSavings(product, [offer('target', 85.5), offer('ebay', 90)])).toMatchObject({
      offer: { store: 'target' },
      amount: 14.5,
      percent: 14.5,
    });
    expect(bestSavings(product, [offer('ebay', 110)])?.amount).toBe(-10);
    expect(bestSavings({ ...product, price: null }, [offer('ebay', 1)])?.amount).toBeNull();
    expect(bestSavings(product, [offer('ebay', 1, false)])).toBeNull();
  });
});
