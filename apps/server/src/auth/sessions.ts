import { and, eq, gt, lt } from 'drizzle-orm';
import { sessions, users } from '../db/schema';
import type { RepoCtx } from '../db/repo/context';
import { randomToken } from '../lib/crypto';
import { addMs } from '../lib/time';

export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const EXTEND_AFTER_MS = 24 * 3600 * 1000;

export interface SessionInfo {
  sessionId: string;
  userId: string;
  accountId: string;
  email: string;
  csrfToken: string;
  totpEnabled: boolean;
}

export const sessionStore = {
  create(ctx: RepoCtx, userId: string, userAgent?: string) {
    const now = ctx.clock.now();
    const row = {
      id: randomToken(32),
      userId,
      csrfToken: randomToken(24),
      expiresAt: addMs(now, SESSION_TTL_MS).toISOString(),
      createdAt: now.toISOString(),
      userAgent: userAgent?.slice(0, 300) ?? null,
    };
    ctx.db.insert(sessions).values(row).run();
    return row;
  },

  /** Returns the session if valid, sliding its expiry forward at most once a day. */
  get(ctx: RepoCtx, id: string): SessionInfo | null {
    const now = ctx.clock.now();
    const row = ctx.db
      .select({ s: sessions, u: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now.toISOString())))
      .get();
    if (!row) return null;
    const expires = new Date(row.s.expiresAt).getTime();
    if (expires - now.getTime() < SESSION_TTL_MS - EXTEND_AFTER_MS) {
      ctx.db
        .update(sessions)
        .set({ expiresAt: addMs(now, SESSION_TTL_MS).toISOString() })
        .where(eq(sessions.id, id))
        .run();
    }
    return {
      sessionId: row.s.id,
      userId: row.u.id,
      accountId: row.u.accountId,
      email: row.u.email,
      csrfToken: row.s.csrfToken,
      totpEnabled: Boolean(row.u.totpSecretEnc),
    };
  },

  delete(ctx: RepoCtx, id: string) {
    ctx.db.delete(sessions).where(eq(sessions.id, id)).run();
  },
  deleteForUser(ctx: RepoCtx, userId: string, exceptId?: string) {
    const all = ctx.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.userId, userId))
      .all();
    for (const s of all) if (s.id !== exceptId) this.delete(ctx, s.id);
  },
  purgeExpired(ctx: RepoCtx) {
    ctx.db.delete(sessions).where(lt(sessions.expiresAt, ctx.clock.now().toISOString())).run();
  },
};
