import { eq } from 'drizzle-orm';
import { accounts } from '../schema';
import { nowIso, type RepoCtx } from './context';
import { ulid } from '../../lib/ids';

export const accountsRepo = {
  create(ctx: RepoCtx, name: string, timezone = 'America/Los_Angeles') {
    const row = { id: ulid(), name, timezone, currency: 'USD', createdAt: nowIso(ctx) };
    ctx.db.insert(accounts).values(row).run();
    return row;
  },
  get(ctx: RepoCtx, id: string) {
    return ctx.db.select().from(accounts).where(eq(accounts.id, id)).get() ?? null;
  },
  first(ctx: RepoCtx) {
    return ctx.db.select().from(accounts).limit(1).get() ?? null;
  },
  list(ctx: RepoCtx) {
    return ctx.db.select().from(accounts).all();
  },
};
