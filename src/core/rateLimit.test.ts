import { describe, expect, it } from 'vitest';
import { memoryKV } from './kv';
import { LIMITS, RateLimiter, RequestLimitError } from './rateLimit';

describe('RateLimiter', () => {
  it('allows 2 requests per lookup', async () => {
    const limiter = new RateLimiter(memoryKV());
    await limiter.withLookup('target', async (lookup) => {
      await lookup.take();
      await lookup.take();
      await expect(lookup.take()).rejects.toMatchObject({ reason: 'per_lookup' });
    });
  });

  it('allows 30 requests per store per hour', async () => {
    let now = 0;
    const limiter = new RateLimiter(memoryKV(), () => now);
    for (let i = 0; i < LIMITS.requestsPerHour; i++) {
      now += 1000;
      await limiter.take('target');
    }
    await expect(limiter.take('target')).rejects.toMatchObject({ reason: 'per_hour' });
    await limiter.take('bestbuy'); // other stores are unaffected
    now += 60 * 60 * 1000;
    await limiter.take('target');
  });

  it('pauses a store for 6 hours after a block', async () => {
    let now = 0;
    const limiter = new RateLimiter(memoryKV(), () => now);
    await limiter.markBlocked('walmart');
    await expect(limiter.checkAvailable('walmart')).rejects.toBeInstanceOf(RequestLimitError);
    await expect(limiter.take('walmart')).rejects.toMatchObject({
      reason: 'cooldown',
      retryAt: LIMITS.blockedCooldownMs,
    });
    now = LIMITS.blockedCooldownMs;
    await limiter.checkAvailable('walmart');
    await limiter.take('walmart');
  });

  it('keeps limits across instances that share storage', async () => {
    const kv = memoryKV();
    await new RateLimiter(kv).markBlocked('ebay');
    await expect(new RateLimiter(kv).checkAvailable('ebay')).rejects.toBeInstanceOf(
      RequestLimitError,
    );
  });

  it('runs lookups for the same store one at a time', async () => {
    const limiter = new RateLimiter(memoryKV());
    const events: string[] = [];
    let releaseFirst!: () => void;
    const first = limiter.withLookup('target', async () => {
      events.push('first start');
      await new Promise<void>((r) => (releaseFirst = r));
      events.push('first end');
    });
    const second = limiter.withLookup('target', async () => {
      events.push('second start');
    });
    const other = limiter.withLookup('bestbuy', async () => {
      events.push('other store');
    });
    await other;
    await Promise.resolve();
    releaseFirst();
    await Promise.all([first, second]);
    expect(events).toEqual(['first start', 'other store', 'first end', 'second start']);
  });

  it('releases the store when a lookup throws', async () => {
    const limiter = new RateLimiter(memoryKV());
    await expect(
      limiter.withLookup('target', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(limiter.withLookup('target', async () => 'ok')).resolves.toBe('ok');
  });
});
