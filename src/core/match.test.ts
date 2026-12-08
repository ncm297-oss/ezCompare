import { describe, expect, it } from 'vitest';
import type { DetectedProduct } from './types';
import {
  jaccard,
  sameProductQueries,
  scoreMatch,
  titleQuery,
  tokens,
  variantAttributes,
  variantsConflict,
} from './match';

const sony = {
  title: 'Sony WH-1000XM6 Wireless Noise Canceling Headphones, Black',
  brand: 'Sony',
  gtin: '00027242044739',
  mpn: 'WH1000XM6/B',
};

describe('scoreMatch', () => {
  it('is 1.0 for the same GTIN even if titles differ', () => {
    expect(
      scoreMatch(sony, { title: 'Totally different', brand: null, gtin: sony.gtin, mpn: null }),
    ).toBe(1);
  });

  it('is 0.9 for the same brand and MPN, ignoring case and punctuation', () => {
    expect(
      scoreMatch(sony, { title: 'Sony headphones', brand: 'SONY', gtin: null, mpn: 'wh1000xm6-b' }),
    ).toBe(0.9);
  });

  it('uses title overlap capped at 0.8 when brand matches', () => {
    const score = scoreMatch(sony, {
      title: 'Sony WH-1000XM6 Wireless Noise Canceling Headphones Black',
      brand: 'Sony',
      gtin: null,
      mpn: null,
    });
    expect(score).toBe(0.8);
  });

  it('discards weak title overlap', () => {
    expect(
      scoreMatch(sony, {
        title: 'Sony Bluetooth Speaker Black',
        brand: 'Sony',
        gtin: null,
        mpn: null,
      }),
    ).toBeNull();
  });

  it('discards a different brand', () => {
    expect(
      scoreMatch(sony, {
        title: sony.title.replace('Sony', 'Bose'),
        brand: 'Bose',
        gtin: null,
        mpn: null,
      }),
    ).toBeNull();
  });

  it('accepts a missing brand when the known brand starts the title', () => {
    expect(scoreMatch(sony, { title: sony.title, brand: null, gtin: null, mpn: null })).toBe(0.8);
  });

  it('discards a different variant', () => {
    expect(
      scoreMatch(
        { title: 'Apple iPhone 17 128GB Black', brand: 'Apple', gtin: null, mpn: null },
        { title: 'Apple iPhone 17 256GB Black', brand: 'Apple', gtin: null, mpn: null },
      ),
    ).toBeNull();
    expect(
      scoreMatch(sony, { ...sony, gtin: null, title: sony.title.replace('Black', 'Silver') }),
    ).toBeNull();
  });
});

describe('variants', () => {
  it('reads sizes, pack counts and colors', () => {
    const v = variantAttributes(
      'Brita Filter 2-Pack, 64 fl oz, 6 Quart, Grey, 15.6" display, Pack of 4',
    );
    expect(Object.fromEntries([...v].map(([k, s]) => [k, [...s].sort()]))).toEqual({
      pack: ['2', '4'],
      oz: ['64'],
      qt: ['6'],
      in: ['15.6'],
      color: ['gray'],
    });
  });

  it('conflicts only when both titles state the attribute', () => {
    expect(variantsConflict('Air Fryer 4qt', 'Air Fryer 6 qt')).toBe(true);
    expect(variantsConflict('Air Fryer 4qt', 'Air Fryer 4 Quart')).toBe(false);
    expect(variantsConflict('Air Fryer 4qt', 'Air Fryer')).toBe(false);
    expect(variantsConflict('Paper Towels 6 Pack', 'Paper Towels, 12-pack')).toBe(true);
  });
});

describe('queries', () => {
  const product: DetectedProduct = {
    sourceStore: 'bestbuy',
    url: 'https://www.bestbuy.com/site/1.p',
    title: 'Sony - WH-1000XM6 Wireless Noise Canceling Headphones - Black',
    brand: 'Sony',
    gtin: '00027242044739',
    mpn: 'WH1000XM6/B',
    category: null,
    price: 399.99,
    imageUrl: null,
  };

  it('tries UPC, then brand and model, then title', () => {
    expect(sameProductQueries(product)).toEqual([
      { kind: 'gtin', query: '027242044739' },
      { kind: 'mpn', query: 'Sony WH1000XM6/B' },
      { kind: 'title', query: 'Sony WH-1000XM6 Wireless Noise Canceling Headphones Black' },
    ]);
  });

  it('uses EAN-13 when there is no UPC form', () => {
    expect(sameProductQueries({ ...product, gtin: '04006381333931', mpn: null })[0]).toEqual({
      kind: 'gtin',
      query: '4006381333931',
    });
  });

  it('limits title queries to 8 words after the brand', () => {
    expect(
      titleQuery({ brand: 'Acme', title: 'Acme one two three four five six seven eight nine ten' }),
    ).toBe('Acme one two three four five six seven eight');
  });
});

describe('tokens and jaccard', () => {
  it('normalizes', () => {
    expect(tokens('The Sony WH-1000XM6, 15.6" (Black)')).toEqual([
      'sony',
      'wh',
      '1000xm6',
      '15.6',
      'black',
    ]);
    expect(jaccard(['a', 'b'], ['b', 'c'])).toBeCloseTo(1 / 3);
    expect(jaccard([], [])).toBe(0);
  });
});
