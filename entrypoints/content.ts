import { defineContentScript } from 'wxt/utils/define-content-script';
import { LOADED_MESSAGE, PRODUCT_DETECTED_MESSAGE } from '../src/core/constants';
import { createDetectionWatcher } from '../src/detect/watch';
import { createProductUi } from '../src/ui/mount';

export default defineContentScript({
  // PLAN.md section 8: runs on all https pages, does nothing unless a product is detected.
  matches: ['https://*/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',
  main(ctx) {
    console.info(LOADED_MESSAGE);
    const showProduct = createProductUi(ctx);
    const watcher = createDetectionWatcher(document, {
      setTimeout: (fn, ms) => ctx.setTimeout(fn, ms),
      onProduct: (product) => {
        console.info(`${PRODUCT_DETECTED_MESSAGE} ${JSON.stringify(product)}`);
        void showProduct(product);
      },
    });
    watcher.start();
    ctx.addEventListener(window, 'wxt:locationchange', () => watcher.onNavigate());
  },
});
