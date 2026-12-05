import type { Env } from './env';
import type { Db } from './db/client';
import type { Clock } from './lib/time';
import type { Crypto } from './lib/crypto';
import type { Logger } from './lib/logger';
import type { RepoCtx } from './db/repo/context';

/** Process-wide dependencies, built once in main.ts (or per test) and passed everywhere. */
export interface AppCtx extends RepoCtx {
  env: Env;
  db: Db;
  clock: Clock;
  crypto: Crypto;
  log: Logger;
}
