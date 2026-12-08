import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DetectedProduct } from '../core/types';
import { detectProduct } from './index';

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function fixture(name: string): Document {
  return parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', name), 'utf8'));
}

function page(head: string, body = ''): Document {
  return parse(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`);
}

function jsonLd(data: unknown): string {
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

describe('detectProduct on store fixtures', () => {
  const cases: [string, string, DetectedProduct][] = [
    [
      'amazon.synthetic.html',
      'https://www.amazon.com/dp/B0SYNTH001',
      {
        sourceStore: 'amazon',
        url: 'https://www.amazon.com/dp/B0SYNTH001',
        title: 'Sony WH-1000XM6 Wireless Noise Canceling Headphones, Black',
        brand: 'Sony',
        gtin: null,
        mpn: 'WH1000XM6/B',
        category: 'Over-Ear Headphones',
        price: 398,
        imageUrl: 'https://m.media-amazon.com/images/I/large.jpg',
      },
    ],
    [
      'walmart.synthetic.html',
      'https://www.walmart.com/ip/123456789',
      {
        sourceStore: 'walmart',
        url: 'https://www.walmart.com/ip/123456789',
        title: 'Instant Pot Duo 7-in-1 Electric Pressure Cooker, 6 Quart',
        brand: 'Instant Pot',
        gtin: '00073854012345',
        mpn: 'IP-DUO60',
        category: null,
        price: 79,
        imageUrl: 'https://i5.walmartimages.com/seo/synthetic-instant-pot.jpeg',
      },
    ],
    [
      'target.synthetic.html',
      'https://www.target.com/p/-/A-90000001',
      {
        sourceStore: 'target',
        url: 'https://www.target.com/p/-/A-90000001',
        title: 'Ninja Air Fryer 4qt - Black AF101',
        brand: 'Ninja',
        gtin: '00195954103218',
        mpn: 'AF101',
        category: 'Air Fryers',
        price: 89.99,
        imageUrl: 'https://target.scene7.com/is/image/Target/synthetic-1',
      },
    ],
    [
      'bestbuy.synthetic.html',
      'https://www.bestbuy.com/site/6500001.p',
      {
        sourceStore: 'bestbuy',
        url: 'https://www.bestbuy.com/site/6500001.p',
        title: 'Sony - WH-1000XM6 Wireless Noise Canceling Headphones - Black',
        brand: 'Sony',
        gtin: '00027242044739',
        mpn: 'WH1000XM6/B',
        category: null,
        price: 399.99,
        imageUrl: 'https://pisces.bbystatic.com/image2/synthetic.jpg',
      },
    ],
    [
      'ebay.synthetic.html',
      'https://www.ebay.com/itm/100000000001',
      {
        sourceStore: 'ebay',
        url: 'https://www.ebay.com/itm/100000000001',
        title: 'Sony WH-1000XM6 Wireless Headphones Black New Sealed',
        brand: 'Sony',
        gtin: '00027242044739',
        mpn: 'WH1000XM6/B',
        category: null,
        price: 349.95,
        imageUrl: 'https://i.ebayimg.com/images/g/synthetic/s-l1600.jpg',
      },
    ],
    [
      'costco.synthetic.html',
      'https://www.costco.com/dyson-v15.product.1700001.html',
      {
        sourceStore: 'costco',
        url: 'https://www.costco.com/dyson-v15.product.1700001.html',
        title: 'Dyson V15 Detect Cordless Vacuum',
        brand: 'Dyson',
        gtin: null,
        mpn: 'V15-DET-1',
        category: null,
        price: 649.99,
        imageUrl: 'https://www.costco.com/images/synthetic-dyson.jpg',
      },
    ],
    [
      'shopify-store.synthetic.html',
      'https://examplegear.test/products/trail-runner-2',
      {
        sourceStore: null,
        url: 'https://examplegear.test/products/trail-runner-2',
        title: 'Trail Runner 2 Water Bottle 24oz',
        brand: 'Example Gear Co.',
        gtin: '04006381333931',
        mpn: null,
        category: null,
        price: 34,
        imageUrl: 'https://examplegear.test/cdn/shop/files/bottle.jpg',
      },
    ],
    [
      'og-only-store.synthetic.html',
      'https://smallkitchen.test/skillet',
      {
        sourceStore: null,
        url: 'https://smallkitchen.test/skillet',
        title: 'Cast Iron Skillet 12 in',
        brand: 'Ironworks',
        gtin: null,
        mpn: null,
        category: null,
        price: 1049.5,
        imageUrl: 'https://smallkitchen.test/img/skillet.jpg',
      },
    ],
  ];

  it.each(cases)('%s', (file, url, expected) => {
    expect(detectProduct(fixture(file), url)).toEqual(expected);
  });

  it('returns null for a store home page', () => {
    expect(
      detectProduct(fixture('non-product.synthetic.html'), 'https://examplegear.test/'),
    ).toBeNull();
  });

  it('returns null for a page priced in another currency', () => {
    expect(detectProduct(fixture('cad-store.synthetic.html'), 'https://example.ca/p/1')).toBeNull();
  });
});

describe('detectProduct edge cases', () => {
  const url = 'https://shop.example.test/p/1';

  it('drops a GTIN with a bad check digit but keeps the product', () => {
    const doc = page(
      jsonLd({
        '@type': 'Product',
        name: 'Widget',
        gtin12: '027242044731',
        offers: { price: '10' },
      }),
    );
    expect(detectProduct(doc, url)).toMatchObject({ title: 'Widget', gtin: null, price: 10 });
  });

  it('returns null when the only identifier is an invalid GTIN', () => {
    const doc = page(jsonLd({ '@type': 'Product', name: 'Widget', gtin12: '027242044731' }));
    expect(detectProduct(doc, url)).toBeNull();
  });

  it('returns null for a product with a title but no price, GTIN or MPN', () => {
    expect(detectProduct(page(jsonLd({ '@type': 'Product', name: 'Widget' })), url)).toBeNull();
  });

  it('accepts a product with only an MPN', () => {
    const doc = page(jsonLd({ '@type': 'Product', name: 'Widget', mpn: 'WX-1' }));
    expect(detectProduct(doc, url)).toMatchObject({ mpn: 'WX-1', price: null });
  });

  it('finds a product nested in mainEntity', () => {
    const doc = page(
      jsonLd({
        '@type': 'ItemPage',
        mainEntity: {
          '@type': 'Product',
          name: 'Nested',
          offers: { price: 5, priceCurrency: 'USD' },
        },
      }),
    );
    expect(detectProduct(doc, url)).toMatchObject({ title: 'Nested', price: 5 });
  });

  it('reads the price from an AggregateOffer', () => {
    const doc = page(
      jsonLd({
        '@type': 'Product',
        name: 'Agg',
        offers: {
          '@type': 'AggregateOffer',
          lowPrice: '19.50',
          highPrice: '25',
          priceCurrency: 'USD',
        },
      }),
    );
    expect(detectProduct(doc, url)).toMatchObject({ price: 19.5 });
  });

  it('accepts full schema.org type URLs', () => {
    const doc = page(jsonLd({ '@type': 'http://schema.org/Product', name: 'Typed', mpn: 'T-1' }));
    expect(detectProduct(doc, url)).toMatchObject({ title: 'Typed' });
  });

  it('fills missing fields from later sources', () => {
    const doc = page(
      jsonLd({ '@type': 'Product', name: 'From JSON-LD', mpn: 'M-1' }) +
        '<meta property="og:type" content="product" />' +
        '<meta property="og:title" content="From OG" />' +
        '<meta property="product:price:amount" content="12.00" />',
    );
    expect(detectProduct(doc, url)).toMatchObject({ title: 'From JSON-LD', mpn: 'M-1', price: 12 });
  });

  it('rejects a non-USD currency stated only in Open Graph', () => {
    const doc = page(
      '<meta property="og:type" content="product" />' +
        '<meta property="og:title" content="Euro thing" />' +
        '<meta property="product:price:amount" content="12.00" />' +
        '<meta property="product:price:currency" content="EUR" />',
    );
    expect(detectProduct(doc, url)).toBeNull();
  });

  it('ignores Amazon selectors on other sites', () => {
    const doc = page(
      '',
      '<span id="productTitle">Lookalike</span><span id="priceblock_ourprice">$5</span>',
    );
    expect(detectProduct(doc, url)).toBeNull();
    expect(detectProduct(doc, 'https://www.amazon.com/dp/X')).toMatchObject({
      title: 'Lookalike',
      price: 5,
    });
  });

  it('reads Amazon model number and UPC from the details table', () => {
    const doc = page(
      '',
      '<span id="productTitle">Table layout</span><a id="bylineInfo">Brand: Acme</a>' +
        '<table id="productDetails_techSpec_section_1">' +
        '<tr><th>Item model number</th><td>AC-100</td></tr>' +
        '<tr><th>UPC</th><td>027242044739</td></tr></table>',
    );
    expect(detectProduct(doc, 'https://www.amazon.com/dp/Y')).toMatchObject({
      brand: 'Acme',
      mpn: 'AC-100',
      gtin: '00027242044739',
      price: null,
    });
  });

  it('drops non-http image URLs', () => {
    const doc = page(
      jsonLd({ '@type': 'Product', name: 'Img', mpn: 'I-1', image: 'javascript:alert(1)' }),
    );
    expect(detectProduct(doc, url)).toMatchObject({ imageUrl: null });
  });

  it('returns null for an invalid URL', () => {
    expect(
      detectProduct(page(jsonLd({ '@type': 'Product', name: 'X', mpn: '1' })), 'not a url'),
    ).toBeNull();
  });
});
