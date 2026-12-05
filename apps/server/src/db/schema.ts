/**
 * Database schema — mirrors spec §5.1 exactly. Money in integer cents, timestamps as ISO-8601 UTC text,
 * ids as ULIDs. JSON columns are TEXT with Drizzle's json mode.
 */
import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const id = () => text('id').primaryKey();
const createdAt = () => text('created_at').notNull();
const updatedAt = () => text('updated_at').notNull();
const json = <T>(name: string, fallback: string) =>
  text(name, { mode: 'json' })
    .$type<T>()
    .notNull()
    .default(sql.raw(`'${fallback}'`));
const bool = (name: string, d = false) => integer(name, { mode: 'boolean' }).notNull().default(d);
const accountRef = () =>
  text('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' });

// Tenancy & auth -------------------------------------------------------------
export const accounts = sqliteTable('accounts', {
  id: id(),
  name: text('name').notNull(),
  timezone: text('timezone').notNull().default('America/Los_Angeles'),
  currency: text('currency').notNull().default('USD'),
  createdAt: createdAt(),
});

export const users = sqliteTable('users', {
  id: id(),
  accountId: accountRef(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  totpSecretEnc: text('totp_secret_enc'),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    csrfToken: text('csrf_token').notNull(),
    expiresAt: text('expires_at').notNull(),
    createdAt: createdAt(),
    userAgent: text('user_agent'),
  },
  (t) => [index('sessions_user').on(t.userId)],
);

export const settings = sqliteTable(
  'settings',
  { accountId: accountRef(), key: text('key').notNull(), value: text('value').notNull() },
  (t) => [primaryKey({ columns: [t.accountId, t.key] })],
);

// Platform connections -------------------------------------------------------
export const connections = sqliteTable(
  'connections',
  {
    id: id(),
    accountId: accountRef(),
    platform: text('platform').notNull(),
    status: text('status').notNull(),
    displayName: text('display_name'),
    externalAccountId: text('external_account_id'),
    credentialsEnc: text('credentials_enc').notNull(),
    scopes: json<string[]>('scopes', '[]'),
    accessExpiresAt: text('access_expires_at'),
    refreshExpiresAt: text('refresh_expires_at'),
    cursors: json<Record<string, string>>('cursors', '{}'),
    lastError: text('last_error'),
    lastSyncAt: text('last_sync_at'),
    config: json<Record<string, unknown>>('config', '{}'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('connections_account_platform_ext').on(
      t.accountId,
      t.platform,
      t.externalAccountId,
    ),
  ],
);

// Inventory ------------------------------------------------------------------
export const shippingProfiles = sqliteTable('shipping_profiles', {
  id: id(),
  accountId: accountRef(),
  name: text('name').notNull(),
  mode: text('mode').notNull(),
  flatCents: integer('flat_cents'),
  handlingDays: integer('handling_days').notNull().default(2),
  platformRefs: json<Record<string, Record<string, unknown>>>('platform_refs', '{}'),
  isDefault: bool('is_default'),
});

export const items = sqliteTable(
  'items',
  {
    id: id(),
    accountId: accountRef(),
    sku: text('sku').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    priceCents: integer('price_cents').notNull(),
    minPriceCents: integer('min_price_cents'),
    costCents: integer('cost_cents'),
    quantity: integer('quantity').notNull().default(1),
    condition: text('condition').notNull().default('used_good'),
    brand: text('brand'),
    model: text('model'),
    categoryInternal: text('category_internal'),
    aspects: json<Record<string, string>>('aspects', '{}'),
    weightGrams: integer('weight_grams'),
    lengthMm: integer('length_mm'),
    widthMm: integer('width_mm'),
    heightMm: integer('height_mm'),
    shippingProfileId: text('shipping_profile_id').references(() => shippingProfiles.id, {
      onDelete: 'set null',
    }),
    etsyEligibility: text('etsy_eligibility'),
    storageLocation: text('storage_location'),
    tags: json<string[]>('tags', '[]'),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('draft'),
    revision: integer('revision').notNull().default(1),
    pendingBuyer: text('pending_buyer'),
    pendingUntil: text('pending_until'),
    listedAt: text('listed_at'),
    soldAt: text('sold_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('items_account_sku').on(t.accountId, t.sku),
    index('items_status').on(t.accountId, t.status, t.updatedAt),
  ],
);

export const itemPhotos = sqliteTable(
  'item_photos',
  {
    id: id(),
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    storageKey: text('storage_key').notNull(),
    thumbKey: text('thumb_key').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bytes: integer('bytes').notNull(),
    sha256: text('sha256').notNull(),
    platformRefs: json<Record<string, Record<string, unknown>>>('platform_refs', '{}'),
    createdAt: createdAt(),
  },
  (t) => [index('item_photos_item').on(t.itemId, t.position)],
);

export const itemOverrides = sqliteTable(
  'item_overrides',
  {
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull(),
    title: text('title'),
    description: text('description'),
    priceCents: integer('price_cents'),
    categoryId: text('category_id'),
    aspects: text('aspects', { mode: 'json' }).$type<Record<string, string>>(),
    extra: json<Record<string, unknown>>('extra', '{}'),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.platform] })],
);

// Listings -------------------------------------------------------------------
export const listings = sqliteTable(
  'listings',
  {
    id: id(),
    accountId: accountRef(),
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull(),
    connectionId: text('connection_id').references(() => connections.id, { onDelete: 'set null' }),
    mode: text('mode').notNull(),
    status: text('status').notNull().default('not_listed'),
    externalId: text('external_id'),
    externalRefs: json<Record<string, unknown>>('external_refs', '{}'),
    url: text('url'),
    publishedRevision: integer('published_revision'),
    lastErrorCode: text('last_error_code'),
    lastError: text('last_error'),
    liveAt: text('live_at'),
    endedAt: text('ended_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('listings_item_platform').on(t.itemId, t.platform),
    index('listings_status').on(t.accountId, t.status),
    index('listings_external').on(t.platform, t.externalId),
  ],
);

export const listingEvents = sqliteTable(
  'listing_events',
  {
    id: id(),
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    reason: text('reason'),
    detail: text('detail'),
    createdAt: createdAt(),
  },
  (t) => [index('listing_events_listing').on(t.listingId, t.createdAt)],
);

export const tasks = sqliteTable(
  'tasks',
  {
    id: id(),
    accountId: accountRef(),
    kind: text('kind').notNull(),
    itemId: text('item_id').references(() => items.id, { onDelete: 'cascade' }),
    listingId: text('listing_id').references(() => listings.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    detail: text('detail'),
    url: text('url'),
    status: text('status').notNull().default('open'),
    dueAt: text('due_at'),
    createdAt: createdAt(),
    doneAt: text('done_at'),
  },
  (t) => [index('tasks_open').on(t.accountId, t.status, t.kind)],
);

// Sales ----------------------------------------------------------------------
export const sales = sqliteTable(
  'sales',
  {
    id: id(),
    accountId: accountRef(),
    itemId: text('item_id')
      .notNull()
      .references(() => items.id),
    listingId: text('listing_id').references(() => listings.id, { onDelete: 'set null' }),
    platform: text('platform').notNull(),
    externalOrderId: text('external_order_id'),
    quantity: integer('quantity').notNull().default(1),
    priceCents: integer('price_cents').notNull(),
    shippingChargedCents: integer('shipping_charged_cents').notNull().default(0),
    feesCents: integer('fees_cents'),
    feesEstimated: bool('fees_estimated', true),
    shippingCostCents: integer('shipping_cost_cents').notNull().default(0),
    paymentMethod: text('payment_method'),
    buyerName: text('buyer_name'),
    status: text('status').notNull().default('pending'),
    soldAt: text('sold_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('sales_platform_order').on(t.platform, t.externalOrderId),
    index('sales_item').on(t.itemId),
    index('sales_date').on(t.accountId, t.soldAt),
  ],
);

// Inbox ----------------------------------------------------------------------
export const contacts = sqliteTable(
  'contacts',
  {
    id: id(),
    accountId: accountRef(),
    platform: text('platform').notNull(),
    externalId: text('external_id').notNull(),
    displayName: text('display_name'),
    blocked: bool('blocked'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('contacts_account_platform_ext').on(t.accountId, t.platform, t.externalId)],
);

export const threads = sqliteTable(
  'threads',
  {
    id: id(),
    accountId: accountRef(),
    platform: text('platform').notNull(),
    channel: text('channel').notNull(),
    connectionId: text('connection_id').references(() => connections.id, { onDelete: 'set null' }),
    externalId: text('external_id'),
    contactId: text('contact_id').references(() => contacts.id, { onDelete: 'set null' }),
    itemId: text('item_id').references(() => items.id, { onDelete: 'set null' }),
    subject: text('subject'),
    replyMeta: json<Record<string, unknown>>('reply_meta', '{}'),
    status: text('status').notNull().default('open'),
    unreadCount: integer('unread_count').notNull().default(0),
    needsReply: bool('needs_reply'),
    scamFlag: text('scam_flag'),
    lastMessageAt: text('last_message_at').notNull(),
    lastSnippet: text('last_snippet'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('threads_account_platform_ext').on(t.accountId, t.platform, t.externalId),
    index('threads_list').on(t.accountId, t.status, t.lastMessageAt),
    index('threads_item').on(t.itemId),
  ],
);

export const messages = sqliteTable(
  'messages',
  {
    id: id(),
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    direction: text('direction').notNull(),
    body: text('body').notNull(),
    externalId: text('external_id'),
    status: text('status').notNull().default('received'),
    auto: bool('auto'),
    intent: text('intent'),
    error: text('error'),
    sentAt: text('sent_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('messages_thread_ext').on(t.threadId, t.externalId),
    index('messages_thread').on(t.threadId, t.sentAt),
  ],
);

export const offers = sqliteTable(
  'offers',
  {
    id: id(),
    accountId: accountRef(),
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    threadId: text('thread_id').references(() => threads.id, { onDelete: 'set null' }),
    externalId: text('external_id').notNull(),
    contactId: text('contact_id').references(() => contacts.id),
    amountCents: integer('amount_cents').notNull(),
    buyerMessage: text('buyer_message'),
    status: text('status').notNull(),
    counterCents: integer('counter_cents'),
    expiresAt: text('expires_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('offers_listing_ext').on(t.listingId, t.externalId)],
);

export const quickReplies = sqliteTable('quick_replies', {
  id: id(),
  accountId: accountRef(),
  label: text('label').notNull(),
  body: text('body').notNull(),
  position: integer('position').notNull(),
});

export const autopilotRules = sqliteTable('autopilot_rules', {
  id: id(),
  accountId: accountRef(),
  name: text('name').notNull(),
  triggerIntent: text('trigger_intent').notNull(),
  condition: json<Record<string, unknown>>('condition', '{}'),
  replyTemplate: text('reply_template').notNull(),
  enabled: bool('enabled'),
  firedCount: integer('fired_count').notNull().default(0),
  createdAt: createdAt(),
});

// Jobs, webhooks, notifications, AI, audit ----------------------------------
export const jobs = sqliteTable(
  'jobs',
  {
    id: id(),
    type: text('type').notNull(),
    payload: json<Record<string, unknown>>('payload', '{}'),
    status: text('status').notNull().default('queued'),
    priority: integer('priority').notNull().default(5),
    runAt: text('run_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(8),
    leaseUntil: text('lease_until'),
    lockedBy: text('locked_by'),
    idempotencyKey: text('idempotency_key').unique(),
    uniqueKey: text('unique_key'),
    lastError: text('last_error'),
    result: text('result', { mode: 'json' }).$type<Record<string, unknown>>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('jobs_ready').on(t.status, t.runAt, t.priority),
    uniqueIndex('jobs_unique_active')
      .on(t.uniqueKey)
      .where(sql`unique_key IS NOT NULL AND status IN ('queued','running')`),
  ],
);

export const webhookEvents = sqliteTable(
  'webhook_events',
  {
    id: id(),
    source: text('source').notNull(),
    externalId: text('external_id'),
    topic: text('topic'),
    payload: text('payload').notNull(),
    verified: bool('verified'),
    processedAt: text('processed_at'),
    error: text('error'),
    receivedAt: text('received_at').notNull(),
  },
  (t) => [uniqueIndex('webhook_events_source_ext').on(t.source, t.externalId)],
);

export const pushSubscriptions = sqliteTable('push_subscriptions', {
  id: id(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: createdAt(),
});

export const notifications = sqliteTable(
  'notifications',
  {
    id: id(),
    accountId: accountRef(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    url: text('url'),
    readAt: text('read_at'),
    channelsSent: json<string[]>('channels_sent', '[]'),
    createdAt: createdAt(),
  },
  (t) => [index('notifications_feed').on(t.accountId, t.createdAt)],
);

export const aiRuns = sqliteTable(
  'ai_runs',
  {
    id: id(),
    accountId: accountRef(),
    task: text('task').notNull(),
    model: text('model').notNull(),
    itemId: text('item_id'),
    threadId: text('thread_id'),
    inputTokens: integer('input_tokens').notNull(),
    outputTokens: integer('output_tokens').notNull(),
    costMicrousd: integer('cost_microusd').notNull(),
    latencyMs: integer('latency_ms').notNull(),
    ok: bool('ok'),
    error: text('error'),
    createdAt: createdAt(),
  },
  (t) => [index('ai_runs_month').on(t.accountId, t.createdAt)],
);

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: id(),
    accountId: text('account_id').notNull(),
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    entity: text('entity'),
    entityId: text('entity_id'),
    detail: text('detail'),
    createdAt: createdAt(),
  },
  (t) => [index('audit_entity').on(t.entity, t.entityId)],
);
