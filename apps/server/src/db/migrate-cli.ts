import { parseEnv } from '../env';
import { openDb } from './client';
const env = parseEnv();
openDb(env.DATABASE_FILE);
console.log(`Migrated ${env.DATABASE_FILE}`);
