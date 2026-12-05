import type { Db } from '../client';
import type { Clock } from '../../lib/time';

/** Everything a repo or service needs; created once at boot and passed down. */
export interface RepoCtx {
  db: Db;
  clock: Clock;
}
export const nowIso = (ctx: RepoCtx) => ctx.clock.now().toISOString();
