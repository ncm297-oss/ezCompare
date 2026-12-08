import { z } from 'zod';
import type { StoreId } from './types';

// PLAN.md section 7, options page. Every field has a default and falls back to it
// when stored data is invalid, so a bad value never breaks the extension.

const STORE_IDS = ['amazon', 'walmart', 'target', 'bestbuy', 'ebay', 'costco'] as const;

const enabledStoresSchema = z
  .object(
    Object.fromEntries(
      STORE_IDS.map((id) => [id, z.boolean().catch(true).default(true)]),
    ) as Record<StoreId, z.ZodDefault<z.ZodCatch<z.ZodBoolean>>>,
  )
  .catch({} as Record<StoreId, boolean>)
  .default({} as Record<StoreId, boolean>);

export const settingsSchema = z.object({
  zip: z
    .string()
    .regex(/^\d{5}$/)
    .nullable()
    .catch(null)
    .default(null),
  enabledStores: enabledStoresSchema,
  /** Start a lookup without a click when the product costs at least this much. */
  autoCheckPrice: z.number().min(0).catch(25).default(25),
  /** Auto-expand the popup when savings reach the greater of these. */
  autoExpandPercent: z.number().min(0).max(100).catch(5).default(5),
  autoExpandDollars: z.number().min(0).catch(10).default(10),
  defaultMode: z.enum(['same', 'similar']).catch('same').default('same'),
  conditions: z
    .array(z.enum(['new', 'refurbished', 'used']))
    .catch(['new'])
    .default(['new']),
  /** Only items sold by the retailer or a highly rated seller. */
  sellerFilter: z.boolean().catch(true).default(true),
});

export type Settings = z.infer<typeof settingsSchema>;

export const SETTINGS_KEY = 'settings';

export function parseSettings(raw: unknown): Settings {
  const parsed = settingsSchema.safeParse(raw ?? {});
  const settings = parsed.success ? parsed.data : settingsSchema.parse({});
  // Fill stores missing from older saved settings.
  const enabled = { ...settings.enabledStores };
  for (const id of STORE_IDS) enabled[id] ??= true;
  return { ...settings, enabledStores: enabled };
}

export function defaultSettings(): Settings {
  return parseSettings({});
}
