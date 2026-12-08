import type { KV } from './kv';
import type { StoreId } from './types';

// PLAN.md section 6.4. These are hard limits.
export const LIMITS = {
  requestsPerLookup: 2,
  requestsPerHour: 30,
  blockedCooldownMs: 6 * 60 * 60 * 1000,
} as const;

const HOUR_MS = 60 * 60 * 1000;

export class RequestLimitError extends Error {
  constructor(
    readonly reason: 'per_lookup' | 'per_hour' | 'cooldown',
    readonly retryAt: number | null,
  ) {
    super(`Request limit reached: ${reason}`);
    this.name = 'RequestLimitError';
  }
}

interface StoreState {
  /** Timestamps of requests in the last hour. */
  requests: number[];
  blockedUntil: number;
}

export class RateLimiter {
  private inFlight = new Map<StoreId, Promise<void>>();

  constructor(
    private kv: KV,
    private now: () => number = Date.now,
  ) {}

  /** Run one lookup for a store; lookups for the same store run one at a time. */
  async withLookup<T>(store: StoreId, fn: (lookup: Lookup) => Promise<T>): Promise<T> {
    const previous = this.inFlight.get(store) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => (release = resolve));
    const chained = previous.then(() => current);
    this.inFlight.set(store, chained);
    await previous;
    try {
      return await fn(new Lookup(this, store));
    } finally {
      release();
      if (this.inFlight.get(store) === chained) this.inFlight.delete(store);
    }
  }

  /** Throws if the store is cooling down after a block. */
  async checkAvailable(store: StoreId): Promise<void> {
    const state = await this.state(store);
    if (state.blockedUntil > this.now()) {
      throw new RequestLimitError('cooldown', state.blockedUntil);
    }
  }

  /** Record one request, or throw if a limit would be exceeded. */
  async take(store: StoreId): Promise<void> {
    const now = this.now();
    const state = await this.state(store);
    if (state.blockedUntil > now) throw new RequestLimitError('cooldown', state.blockedUntil);
    state.requests = state.requests.filter((t) => t > now - HOUR_MS);
    if (state.requests.length >= LIMITS.requestsPerHour) {
      throw new RequestLimitError('per_hour', (state.requests[0] ?? now) + HOUR_MS);
    }
    state.requests.push(now);
    await this.kv.set(key(store), state);
  }

  async markBlocked(store: StoreId): Promise<void> {
    const state = await this.state(store);
    state.blockedUntil = this.now() + LIMITS.blockedCooldownMs;
    await this.kv.set(key(store), state);
  }

  private async state(store: StoreId): Promise<StoreState> {
    const saved = await this.kv.get<StoreState>(key(store));
    return {
      requests: Array.isArray(saved?.requests) ? saved.requests : [],
      blockedUntil: typeof saved?.blockedUntil === 'number' ? saved.blockedUntil : 0,
    };
  }
}

/** Tracks the per-lookup request budget. */
export class Lookup {
  private used = 0;

  constructor(
    private limiter: RateLimiter,
    readonly store: StoreId,
  ) {}

  async take(): Promise<void> {
    if (this.used >= LIMITS.requestsPerLookup) throw new RequestLimitError('per_lookup', null);
    await this.limiter.take(this.store);
    this.used++;
  }
}

function key(store: StoreId): string {
  return `ratelimit:${store}`;
}
