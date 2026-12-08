import { z } from 'zod';
import type { AdapterResult, DetectedProduct, Mode } from './types';

// Content script <-> background, over a long-lived port so results stream in.
export { COMPARE_PORT } from './constants';

export type ToBackground = { type: 'start'; product: DetectedProduct; mode: Mode };
export type ToContent = { type: 'result'; result: AdapterResult } | { type: 'done' };

// Background -> offscreen document.
export type ParseRequest = {
  target: 'offscreen';
  type: 'parse';
  parserId: string;
  html: string;
  url: string;
};
export type ParseResponse = { ok: true; value: unknown } | { ok: false; error: string };

// Content script -> background: one-off request for the parsed settings, so the
// content script (which runs on every page) does not bundle the validation library.
export type SettingsRequest = { type: 'getSettings' };

// Product data comes from web pages, so the background validates it before use.
const storeId = z.enum(['amazon', 'walmart', 'target', 'bestbuy', 'ebay', 'costco']);
export const detectedProductSchema = z.object({
  sourceStore: storeId.nullable(),
  url: z.string().url().max(2048),
  title: z.string().min(1).max(500),
  brand: z.string().max(200).nullable(),
  gtin: z
    .string()
    .regex(/^\d{14}$/)
    .nullable(),
  mpn: z.string().max(100).nullable(),
  category: z.string().max(200).nullable(),
  price: z.number().positive().finite().nullable(),
  imageUrl: z.string().max(2048).nullable(),
});

export const startMessageSchema = z.object({
  type: z.literal('start'),
  product: detectedProductSchema,
  mode: z.enum(['same', 'similar']),
});
