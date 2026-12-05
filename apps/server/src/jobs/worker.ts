import os from 'node:os';
import type { AppCtx } from '../context';
import { accountsRepo } from '../db/repo/accounts';
import { settingsService } from '../services/settings';
import { queue, type JobRow } from './queue';
import { getHandler } from './handlers';

/** Max concurrent jobs per platform so one slow platform can't starve the rest (spec §9.1). */
export const PLATFORM_LIMITS: Record<string, number> = {
  ebay: 2,
  etsy: 2,
  shopify: 2,
  reverb: 2,
  gmail: 1,
  imap: 1,
  craigslist: 1,
};

export interface WorkerEvents {
  onDone?(job: JobRow, result: Record<string, unknown> | void): void;
  onFailed?(job: JobRow, status: 'queued' | 'dead', err: unknown): void;
}

export class Worker {
  readonly id = `${os.hostname()}:${process.pid}:${Math.random().toString(36).slice(2, 8)}`;
  lastBeatAt: string | null = null;
  private running = new Map<string, { job: JobRow; promise: Promise<void> }>();
  private perPlatform = new Map<string, number>();
  private stopped = true;
  private timers: NodeJS.Timeout[] = [];
  private loopTimer: NodeJS.Timeout | null = null;

  constructor(
    private ctx: AppCtx,
    private opts: { concurrency: number; events?: WorkerEvents } = { concurrency: 4 },
  ) {}

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    this.heartbeat();
    this.timers.push(setInterval(() => this.heartbeat(), 15_000));
    this.timers.push(setInterval(() => queue.reap(this.ctx), 30_000));
    this.timers.push(
      setInterval(() => {
        for (const { job } of this.running.values()) queue.extendLease(this.ctx, job.id);
      }, 20_000),
    );
    this.loop();
  }

  private loop() {
    if (this.stopped) return;
    const started = this.fill();
    this.loopTimer = setTimeout(() => this.loop(), started > 0 ? 10 : 250);
  }

  /** Start as many jobs as capacity allows. Returns how many were started. */
  fill(): number {
    let started = 0;
    while (this.running.size < this.opts.concurrency) {
      const saturated = Object.entries(PLATFORM_LIMITS)
        .filter(([p, max]) => (this.perPlatform.get(p) ?? 0) >= max)
        .map(([p]) => p);
      const job = queue.lease(this.ctx, this.id, { skipPlatforms: saturated });
      if (!job) break;
      started++;
      const platform = (job.payload as { platform?: string }).platform;
      if (platform) this.perPlatform.set(platform, (this.perPlatform.get(platform) ?? 0) + 1);
      const promise = this.execute(job).finally(() => {
        this.running.delete(job.id);
        if (platform) this.perPlatform.set(platform, (this.perPlatform.get(platform) ?? 1) - 1);
      });
      this.running.set(job.id, { job, promise });
    }
    return started;
  }

  /** Test helper: run until the queue has nothing runnable right now. */
  async drain(maxRounds = 50) {
    for (let i = 0; i < maxRounds; i++) {
      const started = this.fill();
      if (started === 0 && this.running.size === 0) return;
      await Promise.all([...this.running.values()].map((r) => r.promise));
    }
  }

  private async execute(job: JobRow) {
    const handler = getHandler(job.type);
    try {
      if (!handler) throw new Error(`No handler registered for job type "${job.type}"`);
      const result = await handler({
        ...this.ctx,
        job,
        extendLease: () => queue.extendLease(this.ctx, job.id),
      });
      queue.complete(this.ctx, job.id, result ?? undefined);
      this.opts.events?.onDone?.(job, result);
    } catch (err) {
      const status = queue.fail(this.ctx, job, err);
      this.ctx.log.warn(
        { jobId: job.id, type: job.type, status, err: (err as Error).message },
        'job failed',
      );
      this.opts.events?.onFailed?.(job, status, err);
    }
  }

  private heartbeat() {
    this.lastBeatAt = this.ctx.clock.now().toISOString();
    for (const a of accountsRepo.list(this.ctx))
      settingsService.setInternal(this.ctx, a.id, '_worker_heartbeat', this.lastBeatAt);
  }

  /** Stop leasing; wait up to `graceMs` for running jobs (unfinished ones are reaped later). */
  async stop(graceMs = 20_000) {
    this.stopped = true;
    if (this.loopTimer) clearTimeout(this.loopTimer);
    this.timers.forEach(clearInterval);
    this.timers = [];
    const all = Promise.all([...this.running.values()].map((r) => r.promise));
    await Promise.race([all, new Promise((r) => setTimeout(r, graceMs))]);
  }
}
