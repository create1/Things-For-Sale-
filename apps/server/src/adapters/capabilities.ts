import type { Capabilities } from './types';

type Limits = Capabilities['limits'];
const none = { create: false, revise: false, end: false, pause: false, photos: false };

/** Assisted platforms: we prepare the text, you post it. Nothing is automated. */
export const assistedCapabilities = (
  limits: Limits,
  channel: 'email' | 'manual' = 'manual',
): Capabilities => ({
  listings: none,
  messages: { read: channel === 'email', reply: channel === 'email', channel },
  offers: { read: false, respond: false },
  orders: { read: false, webhook: false },
  importListings: false,
  limits,
  pollIntervals: {},
});

/** API platforms per the capability matrix (spec §2.2, §9.3). */
export const API_CAPABILITIES: Record<
  'ebay' | 'etsy' | 'shopify' | 'reverb',
  (l: Limits) => Capabilities
> = {
  ebay: (limits) => ({
    listings: { create: true, revise: true, end: true, pause: false, photos: true },
    messages: { read: true, reply: true, channel: 'api' },
    offers: { read: true, respond: true },
    orders: { read: true, webhook: false },
    importListings: true,
    limits,
    pollIntervals: { messagesSec: 120, ordersSec: 120, offersSec: 300 },
  }),
  etsy: (limits) => ({
    listings: { create: true, revise: true, end: true, pause: true, photos: true },
    messages: { read: false, reply: false, channel: 'manual' },
    offers: { read: false, respond: false },
    orders: { read: true, webhook: false },
    importListings: true,
    limits,
    pollIntervals: { ordersSec: 300 },
  }),
  shopify: (limits) => ({
    listings: { create: true, revise: true, end: true, pause: true, photos: true },
    messages: { read: false, reply: false, channel: 'manual' },
    offers: { read: false, respond: false },
    orders: { read: true, webhook: true },
    importListings: true,
    limits,
    pollIntervals: { ordersSec: 900 },
  }),
  reverb: (limits) => ({
    listings: { create: true, revise: true, end: true, pause: false, photos: true },
    messages: { read: true, reply: true, channel: 'api' },
    offers: { read: true, respond: true },
    orders: { read: true, webhook: false },
    importListings: true,
    limits,
    pollIntervals: { messagesSec: 300, ordersSec: 300, offersSec: 300 },
  }),
};

export const fullCapabilities = (limits: Limits): Capabilities => ({
  listings: { create: true, revise: true, end: true, pause: true, photos: true },
  messages: { read: true, reply: true, channel: 'api' },
  offers: { read: true, respond: true },
  orders: { read: true, webhook: true },
  importListings: true,
  limits,
  pollIntervals: { messagesSec: 60, ordersSec: 60, offersSec: 60 },
});
