import { describe, expect, it } from 'vitest';
import { storeForHostname } from './registry';

describe('storeForHostname', () => {
  it.each([
    ['www.amazon.com', 'amazon'],
    ['amazon.com', 'amazon'],
    ['www.bestbuy.com', 'bestbuy'],
    ['WWW.TARGET.COM.', 'target'],
    ['www.ebay.com', 'ebay'],
    ['www.costco.com', 'costco'],
    ['www.walmart.com', 'walmart'],
  ])('%s -> %s', (host, store) => {
    expect(storeForHostname(host)).toBe(store);
  });

  it.each(['amazon.co.uk', 'notamazon.com', 'amazon.com.evil.test', 'examplegear.test'])(
    'does not match %s',
    (host) => {
      expect(storeForHostname(host)).toBeNull();
    },
  );
});
