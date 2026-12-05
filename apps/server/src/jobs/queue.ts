import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import { jobs } from '../db/schema';
import type { RepoCtx } from '../db/repo/context';
import { ulid } from '../lib/ids';
import { addMs } from '../lib/time';
import { AdapterError } from '../adapters/errors';

export type JobRow = typeof jobs.$inferSelect;
export const PARKED_UNTIL = '9999-12-31T00:00:00.000Z';
export const LEASE_MS = 60_000;
const MAX_RATE_DEFERRALS = 3;

export interface EnqueueOpts {
  runAt?: Date;
  priority?: number;
  idempotencyKey?: string;
  uniqueKey?: string;
  maxAttempts?: number;
}

/** Exponential backoff: min(30s · 2^(attempts−1), 1h) ± 20% jitter (spec §9.1). */
export function backoffMs(attempts: number, rand: () => number = Math.random): number {
  const base = Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 3_600_000);
  return Math.round(base * (0.8 + rand() * 0.4));
}

export const queue = {
  enqueue(
    ctx: RepoCtx,
    type: string,
    payload: Record<string, unknown>,
    opts: EnqueueOpts = {},
  ): JobRow | null {
    if (opts.idempotencyKey) {
      const existing = ctx.db
        .select()
        .from(jobs)
        .where(eq(jobs.idempotencyKey, opts.idempotencyKey))
        .get();
      if (existing) return existing;
    }
    const now = ctx.clock.now();
    const row = {
      id: ulid(),
      type,
      payload,
      status: 'queued',
      priority: opts.priority ?? 5,
      runAt: (opts.runAt ?? now).toISOString(),
      attempts: 0,
      maxAttempts: opts.maxAttempts ?? 8,
      idempotencyKey: opts.idempotencyKey ?? null,
      uniqueKey: opts.uniqueKey ?? null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    // A unique-key conflict means an equivalent job is already queued/running: skip silently.
    const res = ctx.db.insert(jobs).values(row).onConflictDoNothing().run();
    if (res.changes === 0) {
      if (opts.idempotencyKey)
        return (
          ctx.db.select().from(jobs).where(eq(jobs.idempotencyKey, opts.idempotencyKey)).get() ??
          null
        );
      return null;
    }
    return ctx.db.select().from(jobs).where(eq(jobs.id, row.id)).get() ?? null;
  },

  /** Atomically claim the next runnable job. `skipPlatforms` excludes jobs whose payload.platform is saturated. */
  lease(
    ctx: RepoCtx,
    workerId: string,
    opts: { types?: string[]; skipPlatforms?: string[] } = {},
  ): JobRow | null {
    const now = ctx.clock.now();
    return ctx.db.$client
      .transaction(() => {
        const conds = [eq(jobs.status, 'queued'), lte(jobs.runAt, now.toISOString())];
        if (opts.types?.length) conds.push(inArray(jobs.type, opts.types));
        if (opts.skipPlatforms?.length) {
          conds.push(
            sql`coalesce(json_extract(${jobs.payload}, '$.platform'), '') NOT IN (${sql.join(
              opts.skipPlatforms.map((p) => sql`${p}`),
              sql`, `,
            )})`,
          );
        }
        const next = ctx.db
          .select({ id: jobs.id })
          .from(jobs)
          .where(and(...conds))
          .orderBy(asc(jobs.priority), asc(jobs.runAt))
          .limit(1)
          .get();
        if (!next) return null;
        ctx.db
          .update(jobs)
          .set({
            status: 'running',
            leaseUntil: addMs(now, LEASE_MS).toISOString(),
            lockedBy: workerId,
            attempts: sql`${jobs.attempts} + 1`,
            updatedAt: now.toISOString(),
          })
          .where(eq(jobs.id, next.id))
          .run();
        return ctx.db.select().from(jobs).where(eq(jobs.id, next.id)).get() ?? null;
      })
      .immediate();
  },

  extendLease(ctx: RepoCtx, id: string) {
    ctx.db
      .update(jobs)
      .set({ leaseUntil: addMs(ctx.clock.now(), LEASE_MS).toISOString() })
      .where(and(eq(jobs.id, id), eq(jobs.status, 'running')))
      .run();
  },

  complete(ctx: RepoCtx, id: string, result?: Record<string, unknown>) {
    ctx.db
      .update(jobs)
      .set({
        status: 'done',
        result: result ?? null,
        leaseUntil: null,
        lockedBy: null,
        lastError: null,
        updatedAt: ctx.clock.now().toISOString(),
      })
      .where(eq(jobs.id, id))
      .run();
  },

  /**
   * Apply the failure policy (spec §9.1, §7.2). Returns the job's new status.
   * rate_limited defers without spending an attempt (up to 3 times); auth parks the job until reconnect.
   */
  fail(
    ctx: RepoCtx,
    job: JobRow,
    err: unknown,
    rand: () => number = Math.random,
  ): 'queued' | 'dead' {
    const now = ctx.clock.now();
    const message = err instanceof Error ? err.message : String(err);
    const kind = err instanceof AdapterError ? err.kind : 'retryable';
    const code = err instanceof AdapterError ? `${err.kind}:${err.code}` : 'error';
    const result = { ...(job.result ?? {}) } as Record<string, unknown>;
    const base = { leaseUntil: null, lockedBy: null, updatedAt: now.toISOString() };

    if (kind === 'auth') {
      const connectionId = (job.payload as { connectionId?: string }).connectionId ?? 'unknown';
      ctx.db
        .update(jobs)
        .set({
          ...base,
          status: 'queued',
          runAt: PARKED_UNTIL,
          attempts: Math.max(0, job.attempts - 1),
          lastError: `parked:auth:${connectionId}: ${message}`,
        })
        .where(eq(jobs.id, job.id))
        .run();
      return 'queued';
    }
    if (kind === 'rate_limited') {
      const deferrals = Number(result.deferrals ?? 0);
      if (deferrals < MAX_RATE_DEFERRALS) {
        const wait = ((err as AdapterError).retryAfterSec ?? 60) * 1000;
        ctx.db
          .update(jobs)
          .set({
            ...base,
            status: 'queued',
            runAt: addMs(now, wait).toISOString(),
            attempts: Math.max(0, job.attempts - 1),
            result: { ...result, deferrals: deferrals + 1 },
            lastError: `${code}: ${message}`,
          })
          .where(eq(jobs.id, job.id))
          .run();
        return 'queued';
      }
    }
    const retryable = kind === 'retryable' || kind === 'rate_limited';
    if (retryable && job.attempts < job.maxAttempts) {
      ctx.db
        .update(jobs)
        .set({
          ...base,
          status: 'queued',
          runAt: addMs(now, backoffMs(job.attempts, rand)).toISOString(),
          lastError: `${code}: ${message}`,
        })
        .where(eq(jobs.id, job.id))
        .run();
      return 'queued';
    }
    ctx.db
      .update(jobs)
      .set({ ...base, status: 'dead', lastError: `${code}: ${message}` })
      .where(eq(jobs.id, job.id))
      .run();
    return 'dead';
  },

  /** Return jobs whose worker died (lease expired) to the queue. Returns how many. */
  reap(ctx: RepoCtx): number {
    const now = ctx.clock.now().toISOString();
    return ctx.db
      .update(jobs)
      .set({ status: 'queued', leaseUntil: null, lockedBy: null, updatedAt: now })
      .where(and(eq(jobs.status, 'running'), lte(jobs.leaseUntil, now)))
      .run().changes;
  },

  replay(ctx: RepoCtx, id: string): boolean {
    const now = ctx.clock.now().toISOString();
    return (
      ctx.db
        .update(jobs)
        .set({ status: 'queued', runAt: now, attempts: 0, lastError: null, updatedAt: now })
        .where(and(eq(jobs.id, id), eq(jobs.status, 'dead')))
        .run().changes > 0
    );
  },

  /** After a reconnect, release every job parked on this connection. */
  resumeParked(ctx: RepoCtx, connectionId: string): number {
    const now = ctx.clock.now().toISOString();
    return ctx.db
      .update(jobs)
      .set({ runAt: now, lastError: null, updatedAt: now })
      .where(
        and(
          eq(jobs.status, 'queued'),
          eq(jobs.runAt, PARKED_UNTIL),
          sql`${jobs.lastError} LIKE ${`parked:auth:${connectionId}:%`}`,
        ),
      )
      .run().changes;
  },

  /** Cancel queued jobs matching a predicate on type + payload field (e.g. publish jobs for a sold item). */
  cancelQueued(ctx: RepoCtx, type: string, field: string, value: string, reason: string): number {
    const now = ctx.clock.now().toISOString();
    return ctx.db
      .update(jobs)
      .set({ status: 'dead', lastError: `cancelled: ${reason}`, updatedAt: now })
      .where(
        and(
          eq(jobs.type, type),
          eq(jobs.status, 'queued'),
          sql`json_extract(${jobs.payload}, ${`$.${field}`}) = ${value}`,
        ),
      )
      .run().changes;
  },

  get(ctx: RepoCtx, id: string) {
    return ctx.db.select().from(jobs).where(eq(jobs.id, id)).get() ?? null;
  },

  list(ctx: RepoCtx, filter: { status?: string; type?: string; limit?: number } = {}) {
    const conds = [];
    if (filter.status) conds.push(eq(jobs.status, filter.status));
    if (filter.type) conds.push(eq(jobs.type, filter.type));
    return ctx.db
      .select()
      .from(jobs)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(sql`${jobs.updatedAt} DESC`)
      .limit(filter.limit ?? 100)
      .all();
  },
};
