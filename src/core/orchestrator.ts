import { STORES } from '../adapters/registry';
import { cacheKey, type ResultCache } from './cache';
import { BlockedError, isBlockedStatus } from './errors';
import { MIN_CONFIDENCE } from './match';
import { RequestLimitError, type RateLimiter } from './rateLimit';
import { sortOffers } from './ranking';
import type { Settings } from './settings';
import type {
  AdapterResult,
  DetectedProduct,
  FetchTextResult,
  Mode,
  SearchContext,
  StoreAdapter,
  StoreId,
} from './types';

// PLAN.md section 6.3: per-adapter timeout. A slow store must not hold up the others.
export const ADAPTER_TIMEOUT_MS = 8000;

export interface CompareDeps {
  adapters: readonly StoreAdapter[];
  settings: Settings;
  cache: ResultCache;
  limiter: RateLimiter;
  fetch: typeof fetch;
  parse: SearchContext['parse'];
  now?: () => number;
  timeoutMs?: number;
}

/**
 * Query every enabled store except the one the user is on. Calls onResult as
 * each store finishes, so the popup can fill in progressively.
 */
export async function compare(
  product: DetectedProduct,
  mode: Mode,
  deps: CompareDeps,
  onResult: (result: AdapterResult) => void,
): Promise<AdapterResult[]> {
  const now = deps.now ?? Date.now;
  const stores = STORES.filter(
    (s) => s.id !== product.sourceStore && deps.settings.enabledStores[s.id],
  );
  return Promise.all(
    stores.map(async ({ id }) => {
      const result = await compareOne(id, product, mode, deps, now);
      onResult(result);
      return result;
    }),
  );
}

async function compareOne(
  store: StoreId,
  product: DetectedProduct,
  mode: Mode,
  deps: CompareDeps,
  now: () => number,
): Promise<AdapterResult> {
  const fail = (status: AdapterResult['status'], message: string): AdapterResult => ({
    store,
    status,
    offers: [],
    fetchedAt: now(),
    message,
  });

  const adapter = deps.adapters.find((a) => a.id === store);
  if (!adapter) return fail('disabled', 'Not supported yet');

  const key = cacheKey(store, product, mode, deps.settings.zip);
  const cached = await deps.cache.get(key);
  if (cached) return cached;

  try {
    await deps.limiter.checkAvailable(store);
  } catch (err) {
    if (err instanceof RequestLimitError) return fail('blocked', pausedMessage(err.retryAt));
    throw err;
  }

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve('timeout');
    }, deps.timeoutMs ?? ADAPTER_TIMEOUT_MS);
  });

  try {
    const outcome = await Promise.race([
      deps.limiter.withLookup(store, (lookup) => {
        const ctx: SearchContext = {
          zip: deps.settings.zip,
          signal: controller.signal,
          parse: deps.parse,
          fetchText: async (url, init): Promise<FetchTextResult> => {
            await lookup.take();
            const res = await deps.fetch(url, {
              credentials: 'include',
              redirect: 'follow',
              headers: { Accept: 'text/html,application/json', ...init?.headers },
              signal: controller.signal,
            });
            if (isBlockedStatus(res.status)) throw new BlockedError(`HTTP ${res.status}`);
            return { status: res.status, url: res.url || url, text: await res.text() };
          },
        };
        return adapter.search(product, mode, ctx);
      }),
      timeout,
    ]);
    if (outcome === 'timeout') return fail('timeout', 'Took too long');

    const offers = sortOffers(outcome.offers.filter((o) => o.matchConfidence >= MIN_CONFIDENCE));
    const result: AdapterResult = {
      ...outcome,
      store,
      offers,
      status: outcome.status === 'ok' && offers.length === 0 ? 'no_results' : outcome.status,
      fetchedAt: now(),
    };
    await deps.cache.set(key, result);
    return result;
  } catch (err) {
    if (err instanceof BlockedError) {
      await deps.limiter.markBlocked(store);
      return fail('blocked', pausedMessage(now() + 6 * 60 * 60 * 1000));
    }
    if (err instanceof RequestLimitError) {
      return fail(
        'error',
        err.reason === 'cooldown' ? pausedMessage(err.retryAt) : 'Request limit reached, try later',
      );
    }
    if (controller.signal.aborted) return fail('timeout', 'Took too long');
    return fail('error', 'Something went wrong');
  } finally {
    clearTimeout(timer);
  }
}

function pausedMessage(retryAt: number | null): string {
  if (retryAt === null) return 'Paused, try later';
  const time = new Date(retryAt).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Paused until ${time}`;
}
