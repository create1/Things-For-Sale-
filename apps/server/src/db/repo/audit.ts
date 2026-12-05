import { and, desc, eq } from 'drizzle-orm';
import { auditLog } from '../schema';
import { nowIso, type RepoCtx } from './context';
import { ulid } from '../../lib/ids';

export const auditRepo = {
  insert(
    ctx: RepoCtx,
    accountId: string,
    e: { actor: string; action: string; entity?: string; entityId?: string; detail?: unknown },
  ) {
    ctx.db
      .insert(auditLog)
      .values({
        id: ulid(),
        accountId,
        actor: e.actor,
        action: e.action,
        entity: e.entity ?? null,
        entityId: e.entityId ?? null,
        detail: e.detail === undefined ? null : JSON.stringify(e.detail),
        createdAt: nowIso(ctx),
      })
      .run();
  },
  forEntity(ctx: RepoCtx, accountId: string, entity: string, entityId: string) {
    return ctx.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.accountId, accountId),
          eq(auditLog.entity, entity),
          eq(auditLog.entityId, entityId),
        ),
      )
      .orderBy(desc(auditLog.createdAt))
      .all();
  },
};
