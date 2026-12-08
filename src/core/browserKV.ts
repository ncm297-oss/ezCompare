import { browser } from 'wxt/browser';
import type { KV } from './kv';

/** KV over the extension's local storage. */
export function browserKV(): KV {
  const area = browser.storage.local;
  return {
    async get<T>(key: string) {
      const items = await area.get(key);
      return items[key] as T | undefined;
    },
    async set(key, value) {
      await area.set({ [key]: value });
    },
    async remove(key) {
      await area.remove(key);
    },
    async keys(prefix) {
      return Object.keys(await area.get(null)).filter((k) => k.startsWith(prefix));
    },
  };
}
