import { describe, expect, it } from 'vitest';
import { PLATFORM_IDS } from '@listonce/shared';
import { createLogger } from '../lib/logger';
import { HttpClient, redactHeaders } from '../lib/http';
import { AdapterRegistry } from './registry';
import { FakeAdapter, parseFailSpec } from './fake';
import { isAdapterError } from './errors';
import type { Ctx, ListingInput } from './types';

const input = (o: Partial<ListingInput> = {}): ListingInput => ({
  itemId: 'i1',
  sku: 'LO-ABC123',
  revision: 1,
  title: 'Herman Miller Aeron chair, size B',
  description: 'Great chair.',
  priceCents: 45000,
  quantity: 1,
  condition: 'used_good',
  aspects: {},
  photos: [{ id: 'p1', sha256: 'x', width: 1200, height: 900 }],
  shipping: { mode: 'pickup_only', handlingDays: 1 },
  extra: {},
  ...o,
});
const log = createLogger('silent');
const ctx = {
  connection: { id: 'c1', credentials: {}, config: {}, cursors: {} },
  saveCredentials: async () => {},
  http: new HttpClient(log),
  log,
  photos: { read: async () => Buffer.alloc(0), publicUrl: () => '' },
} satisfies Ctx;

describe('registry', () => {
  const r = new AdapterRegistry();
  it('lists 12 platforms (11 real + fake)', () => {
    expect(r.list()).toHaveLength(12);
    for (const id of PLATFORM_IDS) expect(r.has(id)).toBe(true);
    expect(r.list({ includeFake: false })).toHaveLength(11);
  });
  it('resolves assisted adapters only for assisted platforms', () => {
    expect(r.assistedFor('facebook')?.info.createUrl).toBe(
      'https://www.facebook.com/marketplace/create/item',
    );
    expect(r.assistedFor('ebay')).toBeNull();
    expect(r.get('craigslist').info.messageChannel).toBe('gmail');
    expect(
      r
        .get('facebook')
        .info.listingUrlPattern!.test('https://www.facebook.com/marketplace/item/12345/'),
    ).toBe(true);
  });
  it('builds poll plans from capabilities', () => {
    expect(r.pollPlan({ platform: 'ebay' }).map((p) => `${p.type}@${p.everySec}`)).toEqual([
      'messages.poll@120',
      'orders.poll@120',
      'offers.poll@300',
    ]);
    expect(r.pollPlan({ platform: 'facebook' })).toEqual([]);
    expect(r.pollPlan({ platform: 'nope' })).toEqual([]);
  });
  it('assisted validation warns instead of blocking', async () => {
    const issues = await r.get('offerup').validate(input({ title: 'x'.repeat(60) }));
    expect(issues).toEqual([
      expect.objectContaining({ field: 'title', severity: 'warning', code: 'too_long' }),
    ]);
    expect((await r.get('ebay').validate(input({ title: 'x'.repeat(81) })))[0]!.severity).toBe(
      'error',
    );
  });
});

describe('fake adapter contract', () => {
  it('publish → revise → end, and fetchMessages is incremental', async () => {
    const f = new FakeAdapter();
    const pub = await f.publish(ctx, input());
    expect(pub.externalId).toBe('fake-L1');
    const rev = await f.revise(ctx, input({ priceCents: 40000, revision: 2 }), pub);
    expect(rev.externalRefs.revision).toBe(2);
    await f.end(ctx, pub);
    expect(f.listings.get(pub.externalId)!.state).toBe('ended');
    await expect(f.revise(ctx, input(), pub)).rejects.toMatchObject({ kind: 'not_found' });

    f.injectMessage({ body: 'Is this still available?' });
    const p1 = await f.fetchMessages(ctx, null);
    expect(p1.items).toHaveLength(1);
    f.injectMessage({ body: 'Would you take $400?' });
    const p2 = await f.fetchMessages(ctx, p1.cursor);
    expect(p2.items.map((m) => m.body)).toEqual(['Would you take $400?']);
    const sent = await f.sendMessage(
      ctx,
      { externalId: p2.items[0]!.threadExternalId, replyMeta: {} },
      'Yes!',
    );
    expect(sent.messageExternalId).toMatch(/^fake-M/);
  });
  it('injects failures', async () => {
    expect(parseFailSpec('publish:validation, end:not_found')).toEqual({
      publish: 'validation',
      end: 'not_found',
    });
    const f = new FakeAdapter({ fail: 'publish:rate_limited' });
    const err = await f.publish(ctx, input()).catch((e: unknown) => e);
    expect(isAdapterError(err) && err.kind).toBe('rate_limited');
  });
});

describe('HttpClient', () => {
  it('parses JSON, counts by host/status, and redacts secrets', async () => {
    const fakeFetch = (async () =>
      new Response('{"a":1}', {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    const h = new HttpClient(log, fakeFetch);
    const res = await h.request<{ a: number }>({
      url: 'https://api.example.com/x',
      method: 'POST',
      body: { b: 2 },
    });
    expect(res.body.a).toBe(1);
    expect(h.counters.get('api.example.com 201')).toBe(1);
    expect(redactHeaders({ Authorization: 'Bearer s3cret', Accept: 'json' })).toEqual({
      Authorization: '[redacted]',
      Accept: 'json',
    });
  });
  it('turns network failures into retryable errors', async () => {
    const h = new HttpClient(log, (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch);
    await expect(h.request({ url: 'https://api.example.com/' })).rejects.toMatchObject({
      kind: 'retryable',
      code: 'network',
    });
  });
});
