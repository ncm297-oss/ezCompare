import type { KV } from './kv';
import type { AdapterResult, DetectedProduct, Mode, StoreId } from './types';

// PLAN.md section 6.4: cache results by (store, gtin or normalized title, mode, zip) for 3 hours.
export const CACHE_TTL_MS = 3 * 60 * 60 * 1000;
const PREFIX = 'cache:';

interface Entry {
  expires: number;
  result: AdapterResult;
}

export function cacheKey(
  store: StoreId,
  product: DetectedProduct,
  mode: Mode,
  zip: string | null,
): string {
  const id = product.gtin
    ? `gtin:${product.gtin}`
    : `title:${product.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()}`;
  return `${PREFIX}${store}|${id}|${mode}|${zip ?? ''}`;
}

export class ResultCache {
  constructor(
    private kv: KV,
    private now: () => number = Date.now,
  ) {}

  async get(key: string): Promise<AdapterResult | null> {
    const entry = await this.kv.get<Entry>(key);
    if (!entry) return null;
    if (entry.expires <= this.now()) {
      await this.kv.remove(key);
      return null;
    }
    return { ...entry.result, cached: true };
  }

  /** Only cache answers worth reusing: not timeouts, errors or blocks. */
  async set(key: string, result: AdapterResult): Promise<void> {
    if (result.status !== 'ok' && result.status !== 'no_results') return;
    await this.kv.set(key, { expires: this.now() + CACHE_TTL_MS, result } satisfies Entry);
  }

  async prune(): Promise<void> {
    const now = this.now();
    for (const key of await this.kv.keys(PREFIX)) {
      const entry = await this.kv.get<Entry>(key);
      if (!entry || entry.expires <= now) await this.kv.remove(key);
    }
  }

  async clear(): Promise<void> {
    for (const key of await this.kv.keys(PREFIX)) await this.kv.remove(key);
  }
}
