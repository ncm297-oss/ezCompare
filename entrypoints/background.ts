import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { ADAPTERS } from '../src/adapters';
import { runParser } from '../src/adapters/parsers';
import { browserKV } from '../src/core/browserKV';
import { ResultCache } from '../src/core/cache';
import {
  COMPARE_PORT,
  startMessageSchema,
  type ParseRequest,
  type ParseResponse,
  type SettingsRequest,
  type ToContent,
} from '../src/core/messages';
import { compare } from '../src/core/orchestrator';
import { RateLimiter } from '../src/core/rateLimit';
import { SETTINGS_KEY, parseSettings } from '../src/core/settings';

export default defineBackground(() => {
  const kv = browserKV();
  const cache = new ResultCache(kv);
  const limiter = new RateLimiter(kv);

  browser.runtime.onInstalled.addListener(() => {
    void cache.prune();
  });

  const loadSettings = async () =>
    parseSettings((await browser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]);

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) return;
    if ((message as Partial<SettingsRequest> | null)?.type !== 'getSettings') return;
    void loadSettings().then(sendResponse);
    return true; // respond asynchronously
  });

  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== COMPARE_PORT) return;
    // Only our own content scripts and pages may start a comparison.
    if (port.sender?.id !== browser.runtime.id) {
      port.disconnect();
      return;
    }
    let open = true;
    port.onDisconnect.addListener(() => (open = false));
    const send = (msg: ToContent) => {
      if (open) port.postMessage(msg);
    };

    port.onMessage.addListener(async (message: unknown) => {
      const parsed = startMessageSchema.safeParse(message);
      if (!parsed.success) return;
      const { product, mode } = parsed.data;
      const settings = await loadSettings();
      await compare(
        product,
        mode,
        { adapters: ADAPTERS, settings, cache, limiter, fetch: fetch.bind(globalThis), parse },
        (result) => send({ type: 'result', result }),
      );
      send({ type: 'done' });
    });
  });
});

async function parse<T>(parserId: string, html: string, url: string): Promise<T> {
  // Firefox's background page has a DOM; Chrome's service worker does not.
  if (typeof DOMParser !== 'undefined') return runParser(parserId, html, url) as T;
  await ensureOffscreenDocument();
  const request: ParseRequest = { target: 'offscreen', type: 'parse', parserId, html, url };
  const response = (await browser.runtime.sendMessage(request)) as ParseResponse | undefined;
  if (!response) throw new Error('Offscreen parser did not respond');
  if (!response.ok) throw new Error(response.error);
  return response.value as T;
}

let creating: Promise<void> | null = null;

async function ensureOffscreenDocument(): Promise<void> {
  const existing = await browser.runtime.getContexts({
    contextTypes: [browser.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (existing.length > 0) return;
  creating ??= browser.offscreen
    .createDocument({
      url: 'offscreen.html',
      reasons: [browser.offscreen.Reason.DOM_PARSER],
      justification: 'Parse store pages to read prices and delivery estimates',
    })
    .finally(() => {
      creating = null;
    });
  await creating;
}
