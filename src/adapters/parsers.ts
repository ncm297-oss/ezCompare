/**
 * Registered HTML parsers, run in a DOM-capable context (the offscreen document
 * on Chrome). Each takes a parsed Document and the page URL and must return
 * structured-cloneable data. Store adapters add their parsers here.
 */
export const PARSERS: Record<string, (doc: Document, url: string) => unknown> = {};

export function runParser(parserId: string, html: string, url: string): unknown {
  const parser = PARSERS[parserId];
  if (!parser) throw new Error(`Unknown parser: ${parserId}`);
  return parser(new DOMParser().parseFromString(html, 'text/html'), url);
}
