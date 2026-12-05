import { buildApp } from './app';
import { EnvError, parseEnv, type Env } from './env';
import { createLogger } from './lib/logger';
import { openDb } from './db/client';
import { systemClock } from './lib/time';
import { Crypto } from './lib/crypto';
import { registerRoutes } from './routes';
import type { AppCtx } from './context';
import { Worker } from './jobs/worker';
import { Scheduler } from './jobs/scheduler';
import { bus } from './events/bus';
import { AdapterRegistry } from './adapters/registry';
import { FakeAdapter } from './adapters/fake';
import { accountsRepo } from './db/repo/accounts';
import { settingsService } from './services/settings';

async function main() {
  let env: Env;
  try {
    env = parseEnv();
  } catch (e) {
    if (e instanceof EnvError) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }
  const log = createLogger(env.LOG_LEVEL, env.NODE_ENV === 'development');
  const db = openDb(env.DATABASE_FILE);
  const ctx: AppCtx = {
    env,
    db,
    clock: systemClock,
    crypto: new Crypto(env.ENCRYPTION_KEY, env.ENCRYPTION_KEY_PREVIOUS),
    log,
  };

  const registry = new AdapterRegistry(undefined, new FakeAdapter({ fail: env.FAKE_FAIL }));
  const runWorker = env.ROLE !== 'web';
  const runWeb = env.ROLE !== 'worker';
  const worker = runWorker
    ? new Worker(ctx, {
        concurrency: env.WORKER_CONCURRENCY,
        events: {
          onFailed: (job, status) => {
            if (status !== 'dead') return;
            const accountId =
              (job.payload.accountId as string | undefined) ?? accountsRepo.list(ctx)[0]?.id;
            if (accountId)
              bus.publish(accountId, {
                type: 'job.failed',
                data: { jobId: job.id, type: job.type },
              });
          },
        },
      })
    : null;
  const scheduler = runWorker ? new Scheduler(ctx, registry.pollPlan) : null;
  const lastBeat = () => {
    if (worker) return worker.lastBeatAt;
    const a = accountsRepo.list(ctx)[0];
    return a ? (settingsService.getInternal<string>(ctx, a.id, '_worker_heartbeat') ?? null) : null;
  };

  const app = await buildApp({
    env,
    logger: log,
    probe: {
      db: () => Boolean(db.$client.prepare('SELECT 1 AS ok').get()),
      workerLastBeatAt: lastBeat,
    },
    register: (a) => registerRoutes(a, ctx, registry),
  });
  if (runWeb) await app.listen({ port: env.PORT, host: env.HOST });
  worker?.start();
  scheduler?.start();
  log.info({ role: env.ROLE }, 'started');

  const shutdown = async (signal: string) => {
    log.info({ signal }, 'shutting down');
    const force = setTimeout(() => process.exit(1), 25_000);
    scheduler?.stop();
    await Promise.all([app.close(), worker?.stop(20_000)]);
    clearTimeout(force);
    db.$client.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void main();
