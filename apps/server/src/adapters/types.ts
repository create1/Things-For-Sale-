import type { Logger } from 'pino';
import type { Condition, PlatformId as SharedPlatformId, Settings } from '@listonce/shared';
import type { HttpClient } from '../lib/http';

/** The 11 real platforms plus the fake adapter used in tests and demo mode. */
export type PlatformId = SharedPlatformId | 'fake';

export interface Capabilities {
  listings: { create: boolean; revise: boolean; end: boolean; pause: boolean; photos: boolean };
  messages: { read: boolean; reply: boolean; channel: 'api' | 'email' | 'manual' };
  offers: { read: boolean; respond: boolean };
  orders: { read: boolean; webhook: boolean };
  importListings: boolean;
  limits: { titleMax: number; descriptionMax: number; photosMax: number };
  pollIntervals: { messagesSec?: number; ordersSec?: number; offersSec?: number };
}

export interface PlatformInfo {
  id: PlatformId;
  name: string;
  mode: 'api' | 'assisted';
  tier: 'A' | 'B' | 'C' | 'D' | 'E';
  auth: 'oauth2' | 'oauth2_pkce' | 'token' | 'none';
  createUrl?: string;
  listingUrlPattern?: RegExp;
  messageChannel?: PlatformId | 'gmail' | 'imap';
  capabilities: Capabilities;
  tips: string[];
  /** Fields whose values haven't been confirmed against the platform. */
  unverified: string[];
}

export interface Credentials {
  accessToken?: string;
  refreshToken?: string;
  accessExpiresAt?: string;
  refreshExpiresAt?: string;
  apiKey?: string;
  [k: string]: unknown;
}

export interface PhotoStore {
  read(photoId: string): Promise<Buffer>;
  /** Signed, time-limited public URL (for platforms that fetch photos by URL). */
  publicUrl(photoId: string, ttlSec?: number): string;
}

/** Passed to every call. Adapters never touch the DB. */
export interface Ctx {
  connection: {
    id: string;
    credentials: Credentials;
    config: Record<string, unknown>;
    cursors: Record<string, string>;
  };
  saveCredentials(c: Credentials): Promise<void>;
  http: HttpClient;
  log: Logger;
  photos: PhotoStore;
}

export interface ListingInput {
  itemId: string;
  sku: string;
  revision: number;
  title: string;
  description: string;
  priceCents: number;
  quantity: number;
  condition: Condition;
  brand?: string;
  model?: string;
  categoryId?: string;
  categoryInternal?: string;
  aspects: Record<string, string>;
  photos: {
    id: string;
    sha256: string;
    width: number;
    height: number;
    platformRef?: Record<string, unknown>;
  }[];
  weightGrams?: number;
  dims?: { l: number; w: number; h: number };
  shipping: {
    mode: 'pickup_only' | 'ship_flat' | 'ship_calculated' | 'both';
    flatCents?: number;
    handlingDays: number;
    platformRef?: Record<string, unknown>;
  };
  extra: Record<string, unknown>;
}

export interface ValidationIssue {
  field: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface PublishResult {
  externalId: string;
  url: string;
  externalRefs: Record<string, unknown>;
  photoRefs?: Record<string, Record<string, unknown>>;
  warnings?: string[];
}

export interface NormalizedMessage {
  threadExternalId: string;
  messageExternalId: string;
  direction: 'in' | 'out';
  body: string;
  sentAt: string;
  contact: { externalId: string; displayName?: string };
  listingExternalId?: string;
  subject?: string;
  replyMeta?: Record<string, unknown>;
}
export interface NormalizedOrder {
  externalOrderId: string;
  listingExternalId: string;
  quantity: number;
  priceCents: number;
  shippingChargedCents: number;
  feesCents?: number;
  buyerName?: string;
  status: 'paid' | 'shipped' | 'cancelled' | 'pending';
  soldAt: string;
}
export interface NormalizedOffer {
  externalId: string;
  listingExternalId: string;
  amountCents: number;
  contact: { externalId: string; displayName?: string };
  message?: string;
  status: 'pending' | 'accepted' | 'declined' | 'countered' | 'expired' | 'retracted';
  expiresAt?: string;
}
export interface Page<T> {
  items: T[];
  cursor: string | null;
}

export type Existing = { externalId: string; externalRefs: Record<string, unknown> };
export type AssistedSettings = Pick<Settings, 'pickup_area' | 'assisted_footer'>;

export interface AssistedListing {
  fields: {
    key: 'title' | 'price' | 'description' | 'category' | 'condition' | 'location';
    label: string;
    value: string;
  }[];
  photosMax: number;
  createUrl: string;
  tips: string[];
}

export interface PlatformAdapter {
  info: PlatformInfo;
  // auth
  authorizeUrl?(state: string, redirectUri: string, pkceChallenge?: string): string;
  exchangeCode?(
    code: string,
    redirectUri: string,
    pkceVerifier?: string,
  ): Promise<{
    credentials: Credentials;
    account: { externalId: string; displayName: string };
    config?: Record<string, unknown>;
  }>;
  refreshAuth?(ctx: Ctx): Promise<Credentials>;
  revoke?(ctx: Ctx): Promise<void>;
  setup?(ctx: Ctx): Promise<Record<string, unknown>>;
  // listings
  validate(input: ListingInput, ctx?: Ctx): Promise<ValidationIssue[]>;
  publish?(
    ctx: Ctx,
    input: ListingInput,
    existing?: { externalId?: string; externalRefs: Record<string, unknown> },
  ): Promise<PublishResult>;
  revise?(ctx: Ctx, input: ListingInput, existing: Existing): Promise<PublishResult>;
  pause?(ctx: Ctx, existing: Existing): Promise<void>;
  end?(ctx: Ctx, existing: Existing): Promise<void>;
  importListings?(
    ctx: Ctx,
    cursor: string | null,
  ): Promise<
    Page<ListingInput & { externalId: string; url: string; externalRefs: Record<string, unknown> }>
  >;
  // messages / offers / orders
  fetchMessages?(ctx: Ctx, cursor: string | null): Promise<Page<NormalizedMessage>>;
  sendMessage?(
    ctx: Ctx,
    thread: { externalId: string; replyMeta: Record<string, unknown> },
    body: string,
  ): Promise<{ messageExternalId: string }>;
  fetchOffers?(ctx: Ctx, cursor: string | null): Promise<Page<NormalizedOffer>>;
  respondOffer?(
    ctx: Ctx,
    offer: { externalId: string; listingExternalId: string },
    action: { type: 'accept' | 'decline' | 'counter'; amountCents?: number; message?: string },
  ): Promise<void>;
  fetchOrders?(ctx: Ctx, cursor: string | null): Promise<Page<NormalizedOrder>>;
  handleWebhook?(
    headers: Record<string, string>,
    rawBody: Buffer,
    secret: string,
  ): Promise<{
    verified: boolean;
    deliveryId?: string;
    orders?: NormalizedOrder[];
    messages?: NormalizedMessage[];
  }>;
  // mapping
  mapCondition(c: Condition): string;
  suggestCategory?(ctx: Ctx, title: string): Promise<{ id: string; name: string; path: string }[]>;
  formatAssisted?(input: ListingInput, settings: AssistedSettings): AssistedListing;
}
