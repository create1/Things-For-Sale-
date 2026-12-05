import { CONDITION_LABELS, type Condition } from '@listonce/shared';
import { AdapterError, type AdapterErrorKind } from '../errors';
import { fullCapabilities } from '../capabilities';
import { validateCommon } from '../validate';
import type {
  Ctx,
  Existing,
  ListingInput,
  NormalizedMessage,
  NormalizedOffer,
  NormalizedOrder,
  Page,
  PlatformAdapter,
  PublishResult,
} from '../types';

interface FakeListing {
  externalId: string;
  input: ListingInput;
  state: 'live' | 'paused' | 'ended';
}

/** Parse "publish:validation,end:not_found" → { publish: 'validation', end: 'not_found' }. */
export function parseFailSpec(spec = ''): Record<string, AdapterErrorKind> {
  return Object.fromEntries(
    spec
      .split(',')
      .map((s) => s.trim().split(':'))
      .filter(
        (p): p is [string, AdapterErrorKind] => p.length === 2 && Boolean(p[0]) && Boolean(p[1]),
      ),
  );
}

/**
 * In-memory adapter that supports every capability (spec §7.8). Used in tests and DEMO_MODE.
 * Ids are deterministic: fake-L1, fake-M1, ... per adapter instance.
 */
export class FakeAdapter implements PlatformAdapter {
  readonly info = {
    id: 'fake' as const,
    name: 'Test Market',
    mode: 'api' as const,
    tier: 'A' as const,
    auth: 'token' as const,
    capabilities: fullCapabilities({ titleMax: 80, descriptionMax: 5000, photosMax: 12 }),
    tips: [],
    unverified: [],
  };
  readonly listings = new Map<string, FakeListing>();
  readonly inbox: NormalizedMessage[] = [];
  readonly sent: { threadExternalId: string; body: string; messageExternalId: string }[] = [];
  readonly offers: NormalizedOffer[] = [];
  readonly orders: NormalizedOrder[] = [];
  readonly calls: string[] = [];
  private seq = 0;
  fail: Record<string, AdapterErrorKind>;

  constructor(private opts: { latencyMs?: number; fail?: string; now?: () => Date } = {}) {
    this.fail = parseFailSpec(opts.fail);
  }

  private async step(op: string) {
    this.calls.push(op);
    if (this.opts.latencyMs) await new Promise((r) => setTimeout(r, this.opts.latencyMs));
    const kind = this.fail[op];
    if (kind)
      throw new AdapterError(
        kind,
        `fake_${kind}`,
        `Injected ${kind} failure on ${op}`,
        kind === 'rate_limited' ? 1 : undefined,
        kind === 'validation' ? 'title' : undefined,
      );
  }
  private id(prefix: string) {
    return `fake-${prefix}${++this.seq}`;
  }
  private now() {
    return (this.opts.now?.() ?? new Date()).toISOString();
  }

  async validate(input: ListingInput) {
    return validateCommon(input, this.info.capabilities.limits, 'error');
  }
  mapCondition(c: Condition) {
    return CONDITION_LABELS[c];
  }

  async publish(
    _ctx: Ctx,
    input: ListingInput,
    existing?: { externalId?: string },
  ): Promise<PublishResult> {
    await this.step('publish');
    const externalId =
      existing?.externalId && this.listings.has(existing.externalId)
        ? existing.externalId
        : this.id('L');
    this.listings.set(externalId, { externalId, input, state: 'live' });
    return {
      externalId,
      url: `https://fake.market/item/${externalId}`,
      externalRefs: { sku: input.sku, revision: input.revision },
    };
  }
  async revise(_ctx: Ctx, input: ListingInput, existing: Existing): Promise<PublishResult> {
    await this.step('revise');
    const l = this.listings.get(existing.externalId);
    if (!l || l.state === 'ended')
      throw new AdapterError('not_found', 'fake_not_found', 'Listing not found');
    l.input = input;
    return {
      externalId: l.externalId,
      url: `https://fake.market/item/${l.externalId}`,
      externalRefs: { sku: input.sku, revision: input.revision },
    };
  }
  async pause(_ctx: Ctx, existing: Existing) {
    await this.step('pause');
    const l = this.listings.get(existing.externalId);
    if (!l) throw new AdapterError('not_found', 'fake_not_found', 'Listing not found');
    l.state = 'paused';
  }
  async end(_ctx: Ctx, existing: Existing) {
    await this.step('end');
    const l = this.listings.get(existing.externalId);
    if (!l) throw new AdapterError('not_found', 'fake_not_found', 'Listing not found');
    l.state = 'ended';
  }
  async importListings(_ctx: Ctx, _cursor: string | null) {
    await this.step('importListings');
    const items = [...this.listings.values()]
      .filter((l) => l.state !== 'ended')
      .map((l) => ({
        ...l.input,
        externalId: l.externalId,
        url: `https://fake.market/item/${l.externalId}`,
        externalRefs: {},
      }));
    return { items, cursor: null };
  }

  /** Cursor = index of the next unread entry, so polls are incremental. */
  private page<T>(list: T[], cursor: string | null): Page<T> {
    const from = cursor ? Number(cursor) : 0;
    return { items: list.slice(from), cursor: String(list.length) };
  }
  async fetchMessages(_ctx: Ctx, cursor: string | null) {
    await this.step('fetchMessages');
    return this.page(this.inbox, cursor);
  }
  async sendMessage(
    _ctx: Ctx,
    thread: { externalId: string; replyMeta: Record<string, unknown> },
    body: string,
  ) {
    await this.step('sendMessage');
    const messageExternalId = this.id('M');
    this.sent.push({ threadExternalId: thread.externalId, body, messageExternalId });
    return { messageExternalId };
  }
  async fetchOffers(_ctx: Ctx, cursor: string | null) {
    await this.step('fetchOffers');
    return this.page(this.offers, cursor);
  }
  async respondOffer(
    _ctx: Ctx,
    offer: { externalId: string },
    action: { type: 'accept' | 'decline' | 'counter' },
  ) {
    await this.step('respondOffer');
    const o = this.offers.find((x) => x.externalId === offer.externalId);
    if (!o) throw new AdapterError('not_found', 'fake_not_found', 'Offer not found');
    o.status =
      action.type === 'accept' ? 'accepted' : action.type === 'decline' ? 'declined' : 'countered';
  }
  async fetchOrders(_ctx: Ctx, cursor: string | null) {
    await this.step('fetchOrders');
    return this.page(this.orders, cursor);
  }

  // ── test / demo helpers ──
  injectMessage(m: Partial<NormalizedMessage> & { body: string }): NormalizedMessage {
    const n = this.inbox.length + 1;
    const msg: NormalizedMessage = {
      threadExternalId: m.threadExternalId ?? `fake-T${n}`,
      messageExternalId: m.messageExternalId ?? this.id('M'),
      direction: m.direction ?? 'in',
      sentAt: m.sentAt ?? this.now(),
      contact: m.contact ?? { externalId: `buyer${n}`, displayName: `Buyer ${n}` },
      ...m,
    };
    this.inbox.push(msg);
    return msg;
  }
  injectOrder(listingExternalId: string, priceCents: number): NormalizedOrder {
    const o: NormalizedOrder = {
      externalOrderId: this.id('O'),
      listingExternalId,
      quantity: 1,
      priceCents,
      shippingChargedCents: 0,
      status: 'paid',
      soldAt: this.now(),
    };
    this.orders.push(o);
    return o;
  }
  injectOffer(listingExternalId: string, amountCents: number): NormalizedOffer {
    const o: NormalizedOffer = {
      externalId: this.id('F'),
      listingExternalId,
      amountCents,
      contact: { externalId: 'buyer-offer', displayName: 'Offer Buyer' },
      status: 'pending',
    };
    this.offers.push(o);
    return o;
  }
}
