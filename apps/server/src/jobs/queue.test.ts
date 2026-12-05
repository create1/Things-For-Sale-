import { describe, expect, it } from 'vitest';
import { openDb } from '../db/client';
import { fixedClock } from '../lib/time';
import { AdapterError } from '../adapters/errors';
import { backoffMs, PARKED_UNTIL, queue } from './queue';

const mk = () => ({ db: openDb(':memory:'), clock: fixedClock('2026-12-05T10:00:00Z') });

describe('job queue', () => {
  it('honours idempotency and unique keys', () => {
    const c = mk();
    const a = queue.enqueue(
      c,
      'listing.publish',
      { listingId: 'l1' },
      { idempotencyKey: 'pub:l1:1' },
    );
    const b = queue.enqueue(
      c,
      'listing.publish',
      { listingId: 'l1' },
      { idempotencyKey: 'pub:l1:1' },
    );
    expect(b!.id).toBe(a!.id);
    expect(queue.enqueue(c, 'messages.poll', {}, { uniqueKey: 'mpoll:c1' })).not.toBeNull();
    expect(queue.enqueue(c, 'messages.poll', {}, { uniqueKey: 'mpoll:c1' })).toBeNull();
  });

  it('leases by priority and run time, skipping future jobs', () => {
    const c = mk();
    queue.enqueue(c, 'low', {}, { priority: 9 });
    queue.enqueue(c, 'high', {}, { priority: 1 });
    queue.enqueue(c, 'future', {}, { priority: 0, runAt: new Date('2026-12-06T00:00:00Z') });
    expect(queue.lease(c, 'w1')!.type).toBe('high');
    expect(queue.lease(c, 'w1')!.type).toBe('low');
    expect(queue.lease(c, 'w1')).toBeNull();
  });

  it('skips saturated platforms', () => {
    const c = mk();
    queue.enqueue(c, 'listing.publish', { platform: 'ebay' }, { priority: 1 });
    queue.enqueue(c, 'listing.publish', { platform: 'etsy' }, { priority: 2 });
    expect(
      (queue.lease(c, 'w', { skipPlatforms: ['ebay'] })!.payload as { platform: string }).platform,
    ).toBe('etsy');
  });

  it('retries retryable errors with backoff, then goes dead', () => {
    const c = mk();
    queue.enqueue(c, 't', {}, { maxAttempts: 2 });
    let job = queue.lease(c, 'w')!;
    expect(queue.fail(c, job, new AdapterError('retryable', '500', 'boom'), () => 0.5)).toBe(
      'queued',
    );
    expect(queue.get(c, job.id)!.runAt).toBe('2026-12-05T10:00:30.000Z');
    c.clock.advance(31_000);
    job = queue.lease(c, 'w')!;
    expect(queue.fail(c, job, new Error('again'))).toBe('dead');
    expect(queue.get(c, job.id)!.lastError).toContain('again');
    expect(queue.replay(c, job.id)).toBe(true);
    expect(queue.get(c, job.id)!.status).toBe('queued');
  });

  it('kills validation errors immediately', () => {
    const c = mk();
    queue.enqueue(c, 't', {});
    const job = queue.lease(c, 'w')!;
    expect(
      queue.fail(
        c,
        job,
        new AdapterError('validation', '25002', 'Title too long', undefined, 'title'),
      ),
    ).toBe('dead');
  });

  it('defers rate limits without spending attempts', () => {
    const c = mk();
    queue.enqueue(c, 't', {}, { maxAttempts: 1 });
    const job = queue.lease(c, 'w')!;
    expect(queue.fail(c, job, new AdapterError('rate_limited', '429', 'slow down', 120))).toBe(
      'queued',
    );
    const after = queue.get(c, job.id)!;
    expect(after.attempts).toBe(0);
    expect(after.runAt).toBe('2026-12-05T10:02:00.000Z');
  });

  it('parks auth failures until the connection is resumed', () => {
    const c = mk();
    queue.enqueue(c, 't', { connectionId: 'c1' });
    const job = queue.lease(c, 'w')!;
    queue.fail(c, job, new AdapterError('auth', 'invalid_grant', 'sign in again'));
    expect(queue.get(c, job.id)!.runAt).toBe(PARKED_UNTIL);
    expect(queue.lease(c, 'w')).toBeNull();
    expect(queue.resumeParked(c, 'c1')).toBe(1);
    expect(queue.lease(c, 'w')!.id).toBe(job.id);
  });

  it('reaps expired leases', () => {
    const c = mk();
    queue.enqueue(c, 't', {});
    const job = queue.lease(c, 'w')!;
    expect(queue.reap(c)).toBe(0);
    c.clock.advance(61_000);
    expect(queue.reap(c)).toBe(1);
    expect(queue.get(c, job.id)!.status).toBe('queued');
  });

  it('cancels queued jobs by payload field', () => {
    const c = mk();
    queue.enqueue(c, 'listing.publish', { listingId: 'l1' });
    queue.enqueue(c, 'listing.publish', { listingId: 'l2' });
    expect(queue.cancelQueued(c, 'listing.publish', 'listingId', 'l1', 'item sold')).toBe(1);
  });

  it('computes backoff within jitter bounds and caps at 1h', () => {
    expect(backoffMs(1, () => 0)).toBe(24_000);
    expect(backoffMs(1, () => 1)).toBe(36_000);
    expect(backoffMs(20, () => 0.5)).toBe(3_600_000);
  });
});
