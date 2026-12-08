import { defineContentScript } from 'wxt/utils/define-content-script';
import { LOADED_MESSAGE, PRODUCT_DETECTED_MESSAGE } from '../src/core/constants';
import { createDetectionWatcher } from '../src/detect/watch';

export default defineContentScript({
  // PLAN.md section 8: runs on all https pages, does nothing unless a product is detected.
  matches: ['https://*/*'],
  runAt: 'document_idle',
  main(ctx) {
    console.info(LOADED_MESSAGE);
    const watcher = createDetectionWatcher(document, {
      setTimeout: (fn, ms) => ctx.setTimeout(fn, ms),
      onProduct: (product) => {
        // Phase 1: log only. Phase 2 sends this to the background and shows the pill.
        console.info(`${PRODUCT_DETECTED_MESSAGE} ${JSON.stringify(product)}`);
      },
    });
    watcher.start();
    ctx.addEventListener(window, 'wxt:locationchange', () => watcher.onNavigate());
  },
});
