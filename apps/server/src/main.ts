import { buildApp } from './app';
import { EnvError, parseEnv } from './env';
import { createLogger } from './lib/logger';

async function main() {
  let env;
  try {
    env = parseEnv();
  } catch (e) {
    if (e instanceof EnvError) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }
  const logger = createLogger(env.LOG_LEVEL, env.NODE_ENV === 'development');
  const app = await buildApp({
    env,
    logger,
    probe: { db: () => true, workerLastBeatAt: () => null },
  });
  await app.listen({ port: env.PORT, host: env.HOST });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'shutting down');
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void main();
