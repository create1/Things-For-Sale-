import { auditRepo } from '../db/repo/audit';
import type { RepoCtx } from '../db/repo/context';

export type Actor = `user:${string}` | 'system' | `job:${string}`;

/** Record a mutating action (spec §12.1, Repudiation). Never include secrets or message bodies in detail. */
export function audit(
  ctx: RepoCtx,
  accountId: string,
  actor: Actor,
  action: string,
  entity?: string,
  entityId?: string,
  detail?: unknown,
) {
  auditRepo.insert(ctx, accountId, { actor, action, entity, entityId, detail });
}
