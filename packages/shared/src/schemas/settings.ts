import { z } from 'zod';
import { REPLY_TONES } from '../enums';

const channelPrefs = z.object({
  push: z.boolean(),
  email: z.boolean(),
  sms: z.boolean().default(false),
});

export const Settings = z.object({
  postal_code: z.string().max(10).default(''),
  pickup_area: z.string().max(100).default(''),
  pickup_windows: z.string().max(200).default(''),
  payment_methods: z.array(z.string()).default(['Cash', 'Venmo']),
  reply_tone: z.enum(REPLY_TONES).default('friendly'),
  stale_days: z.number().int().min(1).max(365).default(14),
  assisted_footer: z.string().max(500).default(''),
  'ebay.best_offer': z.boolean().default(true),
  notify: z.record(z.string(), channelPrefs).default({
    message: { push: true, email: false, sms: false },
    offer: { push: true, email: false, sms: false },
    sale: { push: true, email: true, sms: false },
    oversell: { push: true, email: true, sms: false },
    error: { push: true, email: false, sms: false },
    stale: { push: false, email: true, sms: false },
    reauth: { push: true, email: true, sms: false },
  }),
  quiet_hours: z
    .object({ start: z.string(), end: z.string() })
    .default({ start: '22:00', end: '07:00' }),
  'ai.enabled': z.boolean().default(true),
  sold_autoreply: z.boolean().default(false),
  'autopilot.enabled': z.boolean().default(false),
  'offers.auto_decline': z.boolean().default(false),
  'photos.bg_removal': z.boolean().default(false),
  'ui.saved_views': z.array(z.object({ name: z.string(), query: z.string() })).default([]),
  platform_overrides: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
  fees: z
    .record(z.string(), z.object({ pct: z.number(), fixedCents: z.number().int().default(0) }))
    .default({
      ebay: { pct: 13.25, fixedCents: 40 },
      etsy: { pct: 9.5, fixedCents: 45 },
      shopify: { pct: 2.9, fixedCents: 30 },
      facebook: { pct: 0, fixedCents: 0 },
      craigslist: { pct: 0, fixedCents: 0 },
      offerup: { pct: 0, fixedCents: 0 },
      mercari: { pct: 10, fixedCents: 0 },
      poshmark: { pct: 20, fixedCents: 0 },
      depop: { pct: 3.3, fixedCents: 0 },
    }),
});
export type Settings = z.infer<typeof Settings>;
export const SettingsPatch = Settings.partial();
export const SETTINGS_DEFAULTS: Settings = Settings.parse({});
