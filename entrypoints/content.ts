import { defineContentScript } from 'wxt/utils/define-content-script';
import { LOADED_MESSAGE } from '../src/core/constants';

export default defineContentScript({
  // PLAN.md section 8: runs on all https pages, does nothing unless a product is detected.
  matches: ['https://*/*'],
  runAt: 'document_idle',
  main() {
    console.info(LOADED_MESSAGE);
  },
});
