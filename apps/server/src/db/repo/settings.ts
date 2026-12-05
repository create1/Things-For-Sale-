import { and, eq } from 'drizzle-orm';
import { settings } from '../schema';
import type { RepoCtx } from './context';

/** Raw key/value settings, always scoped by account. Values are JSON. */
export const settingsRepo = {
  all(ctx: RepoCtx, accountId: string): Record<string, unknown> {
    const rows = ctx.db.select().from(settings).where(eq(settings.accountId, accountId)).all();
    return Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
  },
  get<T = unknown>(ctx: RepoCtx, accountId: string, key: string): T | undefined {
    const row = ctx.db
      .select()
      .from(settings)
      .where(and(eq(settings.accountId, accountId), eq(settings.key, key)))
      .get();
    return row ? (JSON.parse(row.value) as T) : undefined;
  },
  set(ctx: RepoCtx, accountId: string, key: string, value: unknown) {
    const v = JSON.stringify(value);
    ctx.db
      .insert(settings)
      .values({ accountId, key, value: v })
      .onConflictDoUpdate({ target: [settings.accountId, settings.key], set: { value: v } })
      .run();
  },
  delete(ctx: RepoCtx, accountId: string, key: string) {
    ctx.db
      .delete(settings)
      .where(and(eq(settings.accountId, accountId), eq(settings.key, key)))
      .run();
  },
};
