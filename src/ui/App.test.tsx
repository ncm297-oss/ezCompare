import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdapterResult, DetectedProduct, Offer, StoreId } from '../core/types';
import { App, type StartCompare } from './App';

const product: DetectedProduct = {
  sourceStore: 'bestbuy',
  url: 'https://www.bestbuy.com/site/1.p',
  title: 'Sony WH-1000XM6 Wireless Headphones',
  brand: 'Sony',
  gtin: '00027242044739',
  mpn: null,
  category: null,
  price: 399.99,
  imageUrl: null,
};

function offer(store: StoreId, cost: number, extra: Partial<Offer> = {}): Offer {
  return {
    store,
    url: `https://${store}.example/p`,
    title: product.title,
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
    matchConfidence: 1,
    ...extra,
  };
}

/** A fake comparison the test drives by hand. */
function fakeCompare() {
  let onResult!: (r: AdapterResult) => void;
  let onDone!: () => void;
  const stop = vi.fn();
  const start = vi.fn<StartCompare>((_p, _m, r, d) => {
    onResult = r;
    onDone = d;
    return stop;
  });
  return {
    start,
    stop,
    result: (r: AdapterResult) => act(() => onResult(r)),
    done: () => act(() => onDone()),
  };
}

let root: HTMLElement;

function mount(startCompare: StartCompare, autoStart = false) {
  root = document.createElement('div');
  document.body.append(root);
  act(() => {
    render(
      <App product={product} mode="same" autoStart={autoStart} startCompare={startCompare} />,
      root,
    );
  });
}

const pill = () => root.querySelector<HTMLButtonElement>('.ezc-pill');
const text = () => root.textContent ?? '';
const click = (el: Element | null) => act(() => (el as HTMLElement).click());

afterEach(() => {
  act(() => render(null, root));
  root.remove();
});

describe('App', () => {
  it('waits for a click unless auto start is on', () => {
    const fake = fakeCompare();
    mount(fake.start);
    expect(pill()?.textContent).toBe('Compare prices');
    expect(fake.start).not.toHaveBeenCalled();
    click(pill());
    expect(fake.start).toHaveBeenCalledOnce();
    expect(root.querySelector('.ezc-popup')).not.toBeNull();
  });

  it('starts automatically when asked, without opening the popup', () => {
    const fake = fakeCompare();
    mount(fake.start, true);
    expect(fake.start).toHaveBeenCalledOnce();
    expect(pill()?.textContent).toBe('Checking stores…');
    expect(root.querySelector('.ezc-popup')).toBeNull();
  });

  it('fills in results as they arrive and shows the best saving', () => {
    const fake = fakeCompare();
    mount(fake.start, true);
    fake.result({ store: 'target', status: 'ok', offers: [offer('target', 379.99)], fetchedAt: 0 });
    expect(pill()?.textContent).toBe('Save $20.00 at Target');
    fake.result({
      store: 'walmart',
      status: 'ok',
      offers: [offer('walmart', 349, { shipping: 5.99, price: 343.01, matchConfidence: 0.8 })],
      fetchedAt: 0,
    });
    fake.result({
      store: 'amazon',
      status: 'blocked',
      offers: [],
      fetchedAt: 0,
      message: 'Paused until 3:00 PM',
    });
    fake.done();
    expect(pill()?.textContent).toBe('Save $50.99 at Walmart');

    click(pill());
    const rows = [...root.querySelectorAll('.ezc-link')].map((r) => r.textContent);
    expect(rows[0]).toContain('Walmart$349.00$343.01 + $5.99 shippingLikely match');
    expect(rows[1]).toContain('Target$379.99$379.99 + free shipping');
    expect(text()).toContain('This page$399.99');
    expect(text()).toContain('Amazon: Paused until 3:00 PM');
    expect(root.querySelector('.ezc-link')?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('says when this page is the best price', () => {
    const fake = fakeCompare();
    mount(fake.start, true);
    fake.result({ store: 'target', status: 'ok', offers: [offer('target', 450)], fetchedAt: 0 });
    fake.done();
    expect(pill()?.textContent).toBe('Best price here');
  });

  it('says when nothing was found', () => {
    const fake = fakeCompare();
    mount(fake.start, true);
    fake.result({ store: 'target', status: 'no_results', offers: [], fetchedAt: 0 });
    fake.done();
    expect(pill()?.textContent).toBe('No other offers found');
    click(pill());
    expect(text()).toContain('No matching offers found at other stores.');
    expect(text()).toContain('Target: No match');
  });

  it('says when no store could be checked', () => {
    const fake = fakeCompare();
    mount(fake.start, true);
    fake.result({
      store: 'target',
      status: 'disabled',
      offers: [],
      fetchedAt: 0,
      message: 'Not supported yet',
    });
    fake.done();
    expect(pill()?.textContent).toBe('No stores to check yet');
  });

  it('hides and cancels the lookup', () => {
    const fake = fakeCompare();
    mount(fake.start, true);
    click(root.querySelector('.ezc-hide'));
    expect(root.querySelector('.ezc-pill')).toBeNull();
    expect(fake.stop).toHaveBeenCalled();
  });
});
