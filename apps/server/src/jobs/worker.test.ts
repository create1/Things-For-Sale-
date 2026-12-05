import { describe, expect, it } from 'vitest';
import { testCtx } from '../../test/helpers/testApp';
import { accountsRepo } from '../db/repo/accounts';
import { connections } from '../db/schema';
import { settingsService } from '../services/settings';
import { queue } from './queue';
import { registerHandler } from './handlers';
import { Worker } from './worker';
import { localParts, Scheduler } from './scheduler';

describe('worker', () => {
  it('runs a noop job to completion', async () => {
    const ctx = testCtx();
    const job = queue.enqueue(ctx, 'noop', { hello: 'world' })!;
    const w = new Worker(ctx, { concurrency: 2 });
    await w.drain();
    const done = queue.get(ctx, job.id)!;
    expect(done.status).toBe('done');
    expect(done.result).toEqual({ echoed: { hello: 'world' } });
  });

  it('marks unknown job types dead after retries are exhausted', async () => {
    const ctx = testCtx();
    const job = queue.enqueue(ctx, 'nobody-handles-this', {}, { maxAttempts: 1 })!;
    await new Worker(ctx, { concurrency: 1 }).drain();
    expect(queue.get(ctx, job.id)!.status).toBe('dead');
  });

  it('recovers a job whose worker crashed mid-run', async () => {
    const ctx = testCtx();
    const job = queue.enqueue(ctx, 'noop', {})!;
    queue.lease(ctx, 'crashed-worker'); // leased, never completed
    ctx.clock.advance(61_000);
    expect(queue.reap(ctx)).toBe(1);
    await new Worker(ctx, { concurrency: 1 }).drain();
    expect(queue.get(ctx, job.id)!.status).toBe('done');
  });

  it('respects per-platform limits', async () => {
    const ctx = testCtx();
    let active = 0;
    let peak = 0;
    registerHandler('slow.ebay', async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 20));
      active--;
    });
    for (let i = 0; i < 5; i++) queue.enqueue(ctx, 'slow.ebay', { platform: 'ebay' });
    await new Worker(ctx, { concurrency: 4 }).drain();
    expect(peak).toBe(2);
  });
});

describe('scheduler', () => {
  it('enqueues polls on interval and daily jobs once per local day', () => {
    const ctx = testCtx();
    const a = accountsRepo.create(ctx, 'A', 'America/Los_Angeles');
    const now = ctx.clock.now().toISOString();
    ctx.db
      .insert(connections)
      .values({
        id: 'c1',
        accountId: a.id,
        platform: 'ebay',
        status: 'connected',
        credentialsEnc: 'x',
        createdAt: now,
        updatedAt: now,
      })
      .run();
    const s = new Scheduler(ctx, () => [{ type: 'messages.poll', everySec: 120 }]);
    s.tick();
    expect(queue.list(ctx, { type: 'messages.poll' })).toHaveLength(1);
    // still queued: unique key blocks a duplicate even after the interval
    ctx.clock.advance(121_000);
    s.tick();
    expect(queue.list(ctx, { type: 'messages.poll' })).toHaveLength(1);
    // 10:00Z = 02:00 PT: no daily jobs yet; 12:00Z = 04:00 PT → retention runs
    expect(queue.list(ctx, { type: 'retention.sweep' })).toHaveLength(0);
    ctx.clock.set('2026-12-05T12:00:00Z');
    s.tick();
    s.tick();
    expect(queue.list(ctx, { type: 'retention.sweep' })).toHaveLength(1);
    expect(settingsService.getInternal(ctx, a.id, '_daily:retention.sweep')).toBe('2026-12-05');
  });

  it('formats local time in a timezone', () => {
    expect(localParts(new Date('2026-12-05T17:30:00Z'), 'America/New_York')).toEqual({
      date: '2026-12-05',
      time: '12:30',
    });
  });
});
