import { describe, expect, it } from 'vitest';
import { openDb } from '../client';
import { fixedClock } from '../../lib/time';
import { newSku, ulid } from '../../lib/ids';
import { accountsRepo } from './accounts';
import { settingsRepo } from './settings';
import { auditRepo } from './audit';
import { audit } from '../../services/audit';

const ctx = () => ({ db: openDb(':memory:'), clock: fixedClock('2026-12-05T10:00:00Z') });

describe('repo layer', () => {
  it('scopes settings by account', () => {
    const c = ctx();
    const a = accountsRepo.create(c, 'A');
    const b = accountsRepo.create(c, 'B');
    settingsRepo.set(c, a.id, 'stale_days', 7);
    expect(settingsRepo.get(c, a.id, 'stale_days')).toBe(7);
    expect(settingsRepo.get(c, b.id, 'stale_days')).toBeUndefined();
    expect(settingsRepo.all(c, b.id)).toEqual({});
    settingsRepo.set(c, a.id, 'stale_days', 9);
    expect(settingsRepo.all(c, a.id)).toEqual({ stale_days: 9 });
  });

  it('records audit entries per account', () => {
    const c = ctx();
    const a = accountsRepo.create(c, 'A');
    const b = accountsRepo.create(c, 'B');
    audit(c, a.id, 'user:u1', 'item.update', 'item', 'i1', { field: 'price' });
    expect(auditRepo.forEntity(c, a.id, 'item', 'i1')).toHaveLength(1);
    expect(auditRepo.forEntity(c, b.id, 'item', 'i1')).toHaveLength(0);
  });

  it('generates ids and skus', () => {
    expect(ulid()).toHaveLength(26);
    expect(ulid() < ulid()).toBe(true);
    expect(newSku()).toMatch(/^LO-[A-Z2-9]{6}$/);
  });
});
