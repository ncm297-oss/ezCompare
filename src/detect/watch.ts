import type { DetectedProduct } from '../core/types';
import { detectProduct } from './index';

export interface WatchOptions {
  /** Called once per distinct product (by URL and title). */
  onProduct: (product: DetectedProduct) => void;
  /** Delays in ms between detection attempts on a page. Store pages often render late. */
  attemptDelays?: number[];
  /** Delay after a single page app navigation, so the old page's data is gone. */
  navigationDelay?: number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
}

/**
 * Run product detection on the current page, retrying while the page renders,
 * and again after each single page app navigation (call `onNavigate`).
 */
export function createDetectionWatcher(doc: Document, options: WatchOptions) {
  const delays = options.attemptDelays ?? [0, 1000, 3000];
  const navigationDelay = options.navigationDelay ?? 750;
  const schedule = options.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
  let run = 0;
  let lastKey: string | null = null;

  const attempt = (runId: number, index: number, url: string) => {
    if (runId !== run || doc.location.href !== url) return; // superseded by another navigation
    const product = detectProduct(doc, url);
    if (product) {
      const key = `${product.url}\n${product.title}`;
      if (key !== lastKey) {
        lastKey = key;
        options.onProduct(product);
      }
      return;
    }
    const next = delays[index + 1];
    if (next !== undefined) schedule(() => attempt(runId, index + 1, url), next);
  };

  const start = (initialDelay: number) => {
    const runId = ++run;
    // Read the URL when the first attempt runs, not now: navigation events can
    // fire before the address bar URL changes.
    schedule(() => attempt(runId, 0, doc.location.href), initialDelay + (delays[0] ?? 0));
  };

  return {
    start: () => start(0),
    onNavigate: () => start(navigationDelay),
  };
}
