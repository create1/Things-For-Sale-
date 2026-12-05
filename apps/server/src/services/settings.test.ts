import { describe, expect, it } from 'vitest';
import { openDb } from '../db/client';
import { fixedClock } from '../lib/time';
import { accountsRepo } from '../db/repo/accounts';
import { settingsService } from './settings';

describe('settings service', () => {
  it('returns defaults, merges updates, validates input', () => {
    const ctx = { db: openDb(':memory:'), clock: fixedClock('2026-12-05T00:00:00Z') };
    const a = accountsRepo.create(ctx, 'A');
    expect(settingsService.get(ctx, a.id).stale_days).toBe(14);
    const s = settingsService.update(
      ctx,
      a.id,
      { stale_days: 7, pickup_area: 'Ballard' },
      'user:u',
    );
    expect(s).toMatchObject({ stale_days: 7, pickup_area: 'Ballard', reply_tone: 'friendly' });
    expect(() => settingsService.update(ctx, a.id, { stale_days: 0 }, 'user:u')).toThrow();
    settingsService.setInternal(ctx, a.id, '_worker_heartbeat', 'x');
    expect(settingsService.get(ctx, a.id)).not.toHaveProperty('_worker_heartbeat');
  });
});
