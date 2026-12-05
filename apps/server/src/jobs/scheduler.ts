import { eq } from 'drizzle-orm';
import type { AppCtx } from '../context';
import { connections } from '../db/schema';
import { accountsRepo } from '../db/repo/accounts';
import { settingsService } from '../services/settings';
import { queue } from './queue';

export type ConnectionRow = typeof connections.$inferSelect;

/** Which polls a connection needs and how often, in seconds (spec §9.3). Supplied by the adapter registry. */
export type PollPlan = (c: ConnectionRow) => { type: string; everySec: number }[];

export interface DailyJob {
  type: string;
  /** Local time "HH:MM" in the account's timezone. */
  at: string;
}
export const DAILY_JOBS: DailyJob[] = [
  { type: 'retention.sweep', at: '03:30' },
  { type: 'stale.scan', at: '09:00' },
];
const ERROR_BACKOFF_SEC = 900;

export function localParts(d: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export class Scheduler {
  private lastRun = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private ctx: AppCtx,
    private plan: PollPlan,
    private daily: DailyJob[] = DAILY_JOBS,
  ) {}

  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), 10_000);
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Enqueue every poll whose interval has elapsed and every daily job whose time has passed today. */
  tick() {
    const now = this.ctx.clock.now();
    const conns = this.ctx.db.select().from(connections).all();
    for (const c of conns) {
      if (c.status !== 'connected' && c.status !== 'error') continue;
      if ((c.config as { paused?: boolean }).paused) continue;
      for (const p of this.plan(c)) {
        const key = `${p.type}:${c.id}`;
        const every =
          (c.status === 'error' ? Math.max(p.everySec, ERROR_BACKOFF_SEC) : p.everySec) * 1000;
        const last = this.lastRun.get(key) ?? (c.lastSyncAt ? new Date(c.lastSyncAt).getTime() : 0);
        if (now.getTime() - last >= every) {
          queue.enqueue(
            this.ctx,
            p.type,
            { connectionId: c.id, platform: c.platform },
            { uniqueKey: key },
          );
          this.lastRun.set(key, now.getTime());
        }
      }
    }
    for (const a of accountsRepo.list(this.ctx)) {
      const { date, time } = localParts(now, a.timezone);
      for (const d of this.daily) {
        const marker = `_daily:${d.type}` as const;
        if (time >= d.at && settingsService.getInternal<string>(this.ctx, a.id, marker) !== date) {
          queue.enqueue(
            this.ctx,
            d.type,
            { accountId: a.id },
            { idempotencyKey: `${d.type}:${a.id}:${date}` },
          );
          settingsService.setInternal(this.ctx, a.id, marker, date);
        }
      }
    }
  }

  /** "Sync now": enqueue every poll for a connection immediately. */
  syncNow(connectionId: string) {
    const c = this.ctx.db.select().from(connections).where(eq(connections.id, connectionId)).get();
    if (!c) return 0;
    let n = 0;
    for (const p of this.plan(c)) {
      if (
        queue.enqueue(
          this.ctx,
          p.type,
          { connectionId: c.id, platform: c.platform },
          { uniqueKey: `${p.type}:${c.id}`, priority: 3 },
        )
      )
        n++;
      this.lastRun.set(`${p.type}:${c.id}`, this.ctx.clock.now().getTime());
    }
    return n;
  }
}
