import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetectedProduct } from '../core/types';
import { createDetectionWatcher } from './watch';

function setProduct(name: string | null) {
  document.head.innerHTML = name
    ? `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name, mpn: 'M-1' })}</script>`
    : '';
}

describe('createDetectionWatcher', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/p/1');
    setProduct(null);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('retries until the product renders', () => {
    const found: DetectedProduct[] = [];
    const watcher = createDetectionWatcher(document, { onProduct: (p) => found.push(p) });
    watcher.start();
    vi.advanceTimersByTime(0);
    expect(found).toHaveLength(0);
    setProduct('Late product');
    vi.advanceTimersByTime(1000);
    expect(found.map((p) => p.title)).toEqual(['Late product']);
  });

  it('gives up after the last attempt', () => {
    const onProduct = vi.fn();
    createDetectionWatcher(document, { onProduct }).start();
    vi.advanceTimersByTime(10_000);
    setProduct('Too late');
    vi.advanceTimersByTime(10_000);
    expect(onProduct).not.toHaveBeenCalled();
  });

  it('detects again after a single page app navigation, once per product', () => {
    const found: string[] = [];
    const watcher = createDetectionWatcher(document, { onProduct: (p) => found.push(p.title) });
    setProduct('First');
    watcher.start();
    vi.advanceTimersByTime(0);

    history.pushState(null, '', '/p/2');
    setProduct('Second');
    watcher.onNavigate();
    vi.advanceTimersByTime(750);

    watcher.onNavigate(); // same page again: no duplicate report
    vi.advanceTimersByTime(750);
    expect(found).toEqual(['First', 'Second']);
  });

  it('abandons retries for a page once the URL changes', () => {
    const onProduct = vi.fn();
    const watcher = createDetectionWatcher(document, { onProduct });
    watcher.start();
    vi.advanceTimersByTime(0); // first attempt: no product yet
    history.pushState(null, '', '/elsewhere'); // retries for /p/1 must not report this page
    setProduct('Elsewhere');
    setProduct('Elsewhere');
    vi.advanceTimersByTime(5000);
    expect(onProduct).not.toHaveBeenCalled();
  });
});

describe('createDetectionWatcher navigation timing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/q/1');
    setProduct(null);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles a navigation event that fires before the URL changes', () => {
    const found: DetectedProduct[] = [];
    const watcher = createDetectionWatcher(document, { onProduct: (p) => found.push(p) });
    watcher.onNavigate(); // event fires while the old URL is still current
    history.pushState(null, '', '/q/2');
    setProduct('After navigation');
    vi.advanceTimersByTime(750);
    expect(found.map((p) => p.url)).toEqual([new URL('/q/2', location.href).href]);
  });
});
