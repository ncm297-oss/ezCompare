import { describe, expect, it } from 'vitest';
import { CACHE_TTL_MS, ResultCache, cacheKey } from './cache';
import { memoryKV } from './kv';
import type { AdapterResult, DetectedProduct } from './types';

const product: DetectedProduct = {
  sourceStore: 'bestbuy',
  url: 'https://www.bestbuy.com/site/1.p',
  title: 'Sony WH-1000XM6, Black!',
  brand: 'Sony',
  gtin: null,
  mpn: null,
  category: null,
  price: 399.99,
  imageUrl: null,
};

const ok: AdapterResult = { store: 'target', status: 'ok', offers: [], fetchedAt: 1 };

describe('cacheKey', () => {
  it('uses the GTIN when there is one, else the normalized title', () => {
    expect(cacheKey('target', { ...product, gtin: '00027242044739' }, 'same', '02139')).toBe(
      'cache:target|gtin:00027242044739|same|02139',
    );
    expect(cacheKey('target', product, 'same', null)).toBe(
      'cache:target|title:sony wh 1000xm6 black|same|',
    );
  });
});

describe('ResultCache', () => {
  it('returns entries until they expire', async () => {
    let now = 1000;
    const cache = new ResultCache(memoryKV(), () => now);
    await cache.set('k', ok);
    expect(await cache.get('k')).toEqual({ ...ok, cached: true });
    now += CACHE_TTL_MS;
    expect(await cache.get('k')).toBeNull();
  });

  it('does not cache failures', async () => {
    const cache = new ResultCache(memoryKV());
    for (const status of ['blocked', 'error', 'timeout', 'disabled'] as const) {
      await cache.set(status, { ...ok, status });
      expect(await cache.get(status)).toBeNull();
    }
    await cache.set('none', { ...ok, status: 'no_results' });
    expect(await cache.get('none')).not.toBeNull();
  });

  it('prunes expired entries and clears all', async () => {
    let now = 0;
    const kv = memoryKV();
    const cache = new ResultCache(kv, () => now);
    await cache.set('cache:a', ok);
    now = CACHE_TTL_MS / 2;
    await cache.set('cache:b', ok);
    now = CACHE_TTL_MS + 1;
    await cache.prune();
    expect([...kv.data.keys()]).toEqual(['cache:b']);
    await cache.clear();
    expect(kv.data.size).toBe(0);
  });
});
