import { browser } from 'wxt/browser';
import { runParser } from '../../src/adapters/parsers';
import type { ParseRequest, ParseResponse } from '../../src/core/messages';

// Offscreen document: the background service worker has no DOM, so it sends
// fetched HTML here to be parsed (PLAN.md section 6.3).
browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const msg = message as Partial<ParseRequest> | null;
  if (msg?.target !== 'offscreen' || msg.type !== 'parse') return;
  let response: ParseResponse;
  try {
    response = {
      ok: true,
      value: runParser(String(msg.parserId), String(msg.html), String(msg.url)),
    };
  } catch (err) {
    response = { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  sendResponse(response);
});
