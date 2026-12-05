export const PLATFORM_IDS = [
  'ebay',
  'etsy',
  'shopify',
  'reverb',
  'depop',
  'craigslist',
  'facebook',
  'offerup',
  'mercari',
  'poshmark',
  'nextdoor',
] as const;
export type PlatformId = (typeof PLATFORM_IDS)[number];

/** Platforms that can also appear in demo/test builds. */
export const ALL_PLATFORM_IDS = [...PLATFORM_IDS, 'fake'] as const;
export type AnyPlatformId = (typeof ALL_PLATFORM_IDS)[number];

export const CONDITIONS = [
  'new',
  'new_other',
  'used_like_new',
  'used_good',
  'used_fair',
  'for_parts',
] as const;
export type Condition = (typeof CONDITIONS)[number];
export const CONDITION_LABELS: Record<Condition, string> = {
  new: 'New',
  new_other: 'New (open box)',
  used_like_new: 'Used – like new',
  used_good: 'Used – good',
  used_fair: 'Used – fair',
  for_parts: 'For parts / not working',
};

export const ITEM_STATUSES = [
  'draft',
  'ready',
  'listed',
  'pending_sale',
  'sold',
  'oversold',
  'withdrawn',
  'archived',
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const LISTING_STATUSES = [
  'not_listed',
  'queued',
  'publishing',
  'live',
  'revising',
  'paused',
  'ending',
  'ended',
  'error',
  'needs_manual_removal',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const LISTING_MODES = ['api', 'assisted'] as const;
export type ListingMode = (typeof LISTING_MODES)[number];

export const TASK_KINDS = [
  'post',
  'remove',
  'update',
  'reply_manual',
  'reauth',
  'oversell',
  'relist',
] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const TASK_STATUSES = ['open', 'done', 'dismissed'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const SALE_STATUSES = ['pending', 'completed', 'cancelled'] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];
export const PAYMENT_METHODS = ['platform', 'cash', 'venmo', 'zelle', 'paypal', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const THREAD_CHANNELS = ['api', 'email', 'manual'] as const;
export type ThreadChannel = (typeof THREAD_CHANNELS)[number];
export const THREAD_STATUSES = ['open', 'archived'] as const;
export type ThreadStatus = (typeof THREAD_STATUSES)[number];
export const MESSAGE_DIRECTIONS = ['in', 'out'] as const;
export type MessageDirection = (typeof MESSAGE_DIRECTIONS)[number];
export const MESSAGE_STATUSES = ['received', 'queued', 'sending', 'sent', 'failed'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];
export const MESSAGE_INTENTS = [
  'availability_check',
  'offer',
  'logistics',
  'question',
  'scam',
  'other',
] as const;
export type MessageIntent = (typeof MESSAGE_INTENTS)[number];
export const SCAM_REASONS = [
  'off_platform_payment',
  'verification_code',
  'shipping_agent',
  'overpayment',
  'suspicious_link',
  'email_harvest',
] as const;
export type ScamReason = (typeof SCAM_REASONS)[number];

export const OFFER_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'countered',
  'expired',
  'retracted',
] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const CONNECTION_STATUSES = ['connected', 'needs_reauth', 'error', 'disconnected'] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];
export const CONNECTION_PLATFORMS = [
  'ebay',
  'etsy',
  'shopify',
  'reverb',
  'gmail',
  'imap',
  'depop',
  'fake',
] as const;
export type ConnectionPlatform = (typeof CONNECTION_PLATFORMS)[number];

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed', 'dead'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const SHIPPING_MODES = ['pickup_only', 'ship_flat', 'ship_calculated', 'both'] as const;
export type ShippingMode = (typeof SHIPPING_MODES)[number];

export const ETSY_ELIGIBILITY = ['handmade', 'vintage', 'supply'] as const;
export type EtsyEligibility = (typeof ETSY_ELIGIBILITY)[number];

export const NOTIFICATION_KINDS = [
  'message',
  'offer',
  'sale',
  'oversell',
  'error',
  'stale',
  'reauth',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const REPLY_TONES = ['friendly', 'brief', 'formal'] as const;
export type ReplyTone = (typeof REPLY_TONES)[number];
