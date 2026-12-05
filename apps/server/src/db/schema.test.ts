import { describe, expect, it } from 'vitest';
import { openDb } from './client';
import { accounts, items, jobs } from './schema';

const now = '2026-12-05T00:00:00.000Z';

describe('db schema', () => {
  it('creates every table from the spec', () => {
    const db = openDb(':memory:');
    const names = db.$client
      .prepare(
        "SELECT name FROM sqlite_master WHERE type IN ('table') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' AND name NOT LIKE 'items_fts_%'",
      )
      .all()
      .map((r) => (r as { name: string }).name)
      .sort();
    expect(names).toEqual(
      [
        'accounts',
        'ai_runs',
        'audit_log',
        'autopilot_rules',
        'connections',
        'contacts',
        'item_overrides',
        'item_photos',
        'items',
        'items_fts',
        'jobs',
        'listing_events',
        'listings',
        'messages',
        'notifications',
        'offers',
        'push_subscriptions',
        'quick_replies',
        'sales',
        'sessions',
        'settings',
        'shipping_profiles',
        'tasks',
        'threads',
        'users',
        'webhook_events',
      ].sort(),
    );
    expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('keeps items_fts in sync', () => {
    const db = openDb(':memory:');
    db.insert(accounts).values({ id: 'a1', name: 'Me', createdAt: now }).run();
    db.insert(items)
      .values({
        id: 'i1',
        accountId: 'a1',
        sku: 'LO-AAAAAA',
        title: 'Walnut writing desk',
        priceCents: 18000,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    const search = (q: string) =>
      db.$client
        .prepare(
          'SELECT i.id FROM items_fts f JOIN items i ON i.rowid = f.rowid WHERE items_fts MATCH ?',
        )
        .all(q);
    expect(search('walnut')).toHaveLength(1);
    db.update(items).set({ title: 'Oak table' }).run();
    expect(search('walnut')).toHaveLength(0);
    expect(search('oak')).toHaveLength(1);
    db.delete(items).run();
    expect(search('oak')).toHaveLength(0);
  });

  it('allows only one active job per unique key', () => {
    const db = openDb(':memory:');
    const base = { type: 't', runAt: now, createdAt: now, updatedAt: now, uniqueKey: 'poll:1' };
    db.insert(jobs)
      .values({ id: 'j1', ...base })
      .run();
    expect(() =>
      db
        .insert(jobs)
        .values({ id: 'j2', ...base })
        .run(),
    ).toThrow(/UNIQUE/);
    db.insert(jobs)
      .values({ id: 'j3', ...base, status: 'done' })
      .run();
  });
});
