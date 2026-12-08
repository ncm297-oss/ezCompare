import { render } from 'preact';
import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import {
  createShadowRootUi,
  type ShadowRootContentScriptUi,
} from 'wxt/utils/content-script-ui/shadow-root';
import { COMPARE_PORT } from '../core/constants';
import type { SettingsRequest, ToBackground, ToContent } from '../core/messages';
import type { Settings } from '../core/settings';
import type { DetectedProduct } from '../core/types';
import { App, type StartCompare } from './App';
import './styles.css';

const startCompare: StartCompare = (product, mode, onResult, onDone) => {
  const port = browser.runtime.connect({ name: COMPARE_PORT });
  port.onMessage.addListener((message: unknown) => {
    const msg = message as ToContent;
    if (msg.type === 'result') onResult(msg.result);
    if (msg.type === 'done') {
      onDone();
      port.disconnect();
    }
  });
  port.onDisconnect.addListener(() => onDone());
  port.postMessage({ type: 'start', product, mode } satisfies ToBackground);
  return () => port.disconnect();
};

/** Shows the pill for a detected product, replacing any earlier one. */
export function createProductUi(ctx: ContentScriptContext) {
  let ui: ShadowRootContentScriptUi<HTMLElement> | null = null;

  return async (product: DetectedProduct) => {
    const settings = (await browser.runtime.sendMessage({
      type: 'getSettings',
    } satisfies SettingsRequest)) as Settings;
    ui?.remove();
    ui = await createShadowRootUi(ctx, {
      name: 'ezcompare-ui',
      position: 'inline',
      anchor: 'body',
      append: 'last',
      isolateEvents: true,
      onMount(container) {
        render(
          <App
            product={product}
            mode={settings.defaultMode}
            autoStart={product.price !== null && product.price >= settings.autoCheckPrice}
            startCompare={startCompare}
          />,
          container,
        );
        return container;
      },
      onRemove(container) {
        if (container) render(null, container);
      },
    });
    ui.mount();
  };
}
