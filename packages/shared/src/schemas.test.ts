import { describe, expect, it } from 'vitest';
import { ItemCreate, SETTINGS_DEFAULTS, Settings } from './index';

describe('schemas', () => {
  it('applies item defaults', () => {
    const item = ItemCreate.parse({ title: ' Desk ', priceCents: 18000 });
    expect(item).toMatchObject({
      title: 'Desk',
      quantity: 1,
      condition: 'used_good',
      tags: [],
      aspects: {},
    });
  });
  it('rejects bad items', () => {
    expect(ItemCreate.safeParse({ title: '', priceCents: 1 }).success).toBe(false);
    expect(ItemCreate.safeParse({ title: 'x', priceCents: -5 }).success).toBe(false);
  });
  it('has full settings defaults', () => {
    expect(SETTINGS_DEFAULTS.stale_days).toBe(14);
    expect(SETTINGS_DEFAULTS.fees.ebay?.pct).toBe(13.25);
    expect(Settings.parse({ stale_days: 7 }).reply_tone).toBe('friendly');
  });
});
