import { buildApp } from './app';
import { EnvError, parseEnv, type Env } from './env';
import { createLogger } from './lib/logger';
import { openDb } from './db/client';
import { systemClock } from './lib/time';
import { Crypto } from './lib/crypto';
import { registerRoutes } from './routes';
import type { AppCtx } from './context';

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
  const ctx: AppCtx = { env, db, clock: systemClock, crypto: new Crypto(env.ENCRYPTION_KEY, env.ENCRYPTION_KEY_PREVIOUS), log };

  const app = await buildApp({
    env,
    logger: log,
    probe: {
      db: () => Boolean(db.$client.prepare('SELECT 1 AS ok').get()),
      workerLastBeatAt: () => null,
    },
    register: (a) => registerRoutes(a, ctx),
  });
  await app.listen({ port: env.PORT, host: env.HOST });

  const shutdown = async (signal: string) => {
    log.info({ signal }, 'shutting down');
    await app.close();
    db.$client.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void main();
