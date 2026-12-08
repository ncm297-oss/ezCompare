import { describe, expect, it, vi } from 'vitest';
import { ResultCache } from './cache';
import { BlockedError } from './errors';
import { memoryKV } from './kv';
import { compare, type CompareDeps } from './orchestrator';
import { RateLimiter } from './rateLimit';
import { defaultSettings } from './settings';
import type { AdapterResult, DetectedProduct, Offer, StoreAdapter, StoreId } from './types';

const product: DetectedProduct = {
  sourceStore: 'bestbuy',
  url: 'https://www.bestbuy.com/site/1.p',
  title: 'Sony WH-1000XM6',
  brand: 'Sony',
  gtin: '00027242044739',
  mpn: null,
  category: null,
  price: 399.99,
  imageUrl: null,
};

function offer(store: StoreId, cost: number, matchConfidence = 1): Offer {
  return {
    store,
    url: `https://${store}.example/p`,
    title: 'Sony WH-1000XM6',
    imageUrl: null,
    price: cost,
    shipping: 0,
    estimatedTax: null,
    totalCost: cost,
    delivery: null,
    condition: 'new',
    seller: null,
    membershipRequired: null,
    inStock: true,
    rating: null,
    matchType: 'exact',
    matchConfidence,
  };
}

function adapter(id: StoreId, search: StoreAdapter['search']): StoreAdapter {
  return { id, search };
}

function deps(adapters: StoreAdapter[], overrides: Partial<CompareDeps> = {}): CompareDeps {
  const kv = memoryKV();
  return {
    adapters,
    settings: defaultSettings(),
    cache: new ResultCache(kv),
    limiter: new RateLimiter(kv),
    fetch: vi.fn(async () => new Response('<html></html>', { status: 200 })),
    parse: vi.fn(),
    timeoutMs: 50,
    ...overrides,
  };
}

const ok = (store: StoreId, offers: Offer[]): AdapterResult => ({
  store,
  status: 'ok',
  offers,
  fetchedAt: 0,
});

describe('compare', () => {
  it('skips the source store and disabled stores, reports unsupported ones', async () => {
    const d = deps([adapter('target', async () => ok('target', [offer('target', 389)]))]);
    d.settings.enabledStores.costco = false;
    const results = await compare(product, 'same', d, () => {});
    const byStore = Object.fromEntries(results.map((r) => [r.store, r.status]));
    expect(byStore).toEqual({
      amazon: 'disabled',
      walmart: 'disabled',
      target: 'ok',
      ebay: 'disabled',
    });
  });

  it('reports each store as it finishes', async () => {
    let releaseSlow!: () => void;
    const slow = new Promise<void>((r) => (releaseSlow = r));
    const d = deps(
      [
        adapter('target', async () => {
          await slow;
          return ok('target', [offer('target', 1)]);
        }),
        adapter('walmart', async () => ok('walmart', [offer('walmart', 2)])),
      ],
      { timeoutMs: 5000 },
    );
    const seen: string[] = [];
    const done = compare(product, 'same', d, (r) => seen.push(r.store));
    await vi.waitFor(() => expect(seen).toContain('walmart'));
    expect(seen).not.toContain('target');
    releaseSlow();
    await done;
    expect(seen).toContain('target');
  });

  it('drops weak matches, sorts offers, and turns empty results into no_results', async () => {
    const d = deps([
      adapter('target', async () =>
        ok('target', [offer('target', 300), offer('target', 100, 0.5), offer('target', 200, 0.7)]),
      ),
      adapter('walmart', async () => ok('walmart', [offer('walmart', 1, 0.2)])),
    ]);
    const results = await compare(product, 'same', d, () => {});
    const target = results.find((r) => r.store === 'target');
    expect(target?.offers.map((o) => o.totalCost)).toEqual([200, 300]);
    expect(results.find((r) => r.store === 'walmart')?.status).toBe('no_results');
  });

  it('times out a slow store without holding up the others', async () => {
    const d = deps([
      adapter('target', () => new Promise(() => {})),
      adapter('walmart', async () => ok('walmart', [offer('walmart', 5)])),
    ]);
    const results = await compare(product, 'same', d, () => {});
    expect(results.find((r) => r.store === 'target')?.status).toBe('timeout');
    expect(results.find((r) => r.store === 'walmart')?.status).toBe('ok');
  });

  it('turns an adapter error into status error', async () => {
    const d = deps([
      adapter('target', async () => {
        throw new Error('parser broke');
      }),
    ]);
    const results = await compare(product, 'same', d, () => {});
    expect(results.find((r) => r.store === 'target')).toMatchObject({ status: 'error' });
  });

  it('pauses a store for 6 hours after a block', async () => {
    const search = vi.fn(async () => {
      throw new BlockedError();
    });
    const d = deps([adapter('target', search)]);
    const first = await compare(product, 'same', d, () => {});
    expect(first.find((r) => r.store === 'target')?.status).toBe('blocked');
    const second = await compare(product, 'same', d, () => {});
    expect(second.find((r) => r.store === 'target')).toMatchObject({
      status: 'blocked',
      message: expect.stringMatching(/^Paused until/),
    });
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('treats HTTP 403, 429 and 503 from fetchText as a block', async () => {
    for (const status of [403, 429, 503]) {
      const d = deps(
        [
          adapter('target', async (_p, _m, ctx) => {
            await ctx.fetchText('https://www.target.com/s?searchTerm=1');
            return ok('target', []);
          }),
        ],
        { fetch: vi.fn(async () => new Response('', { status })) },
      );
      const results = await compare(product, 'same', d, () => {});
      expect(results.find((r) => r.store === 'target')?.status).toBe('blocked');
    }
  });

  it('sends cookies and enforces the per-lookup request limit', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('ok', { status: 200 }));
    const d = deps(
      [
        adapter('target', async (_p, _m, ctx) => {
          await ctx.fetchText('https://www.target.com/1');
          await ctx.fetchText('https://www.target.com/2');
          await ctx.fetchText('https://www.target.com/3');
          return ok('target', []);
        }),
      ],
      { fetch: fetchMock },
    );
    const results = await compare(product, 'same', d, () => {});
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: 'include' });
    expect(results.find((r) => r.store === 'target')).toMatchObject({
      status: 'error',
      message: 'Request limit reached, try later',
    });
  });

  it('serves repeat lookups from the cache', async () => {
    const search = vi.fn(async () => ok('target', [offer('target', 10)]));
    const d = deps([adapter('target', search)]);
    await compare(product, 'same', d, () => {});
    const again = await compare(product, 'same', d, () => {});
    expect(search).toHaveBeenCalledTimes(1);
    expect(again.find((r) => r.store === 'target')).toMatchObject({ status: 'ok', cached: true });
  });
});
