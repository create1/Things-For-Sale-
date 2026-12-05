import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');
const num = (d: number) => z.coerce.number().int().positive().default(d);

/** Every environment variable the app reads (spec §15). */
export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: num(3000),
  HOST: z.string().default('0.0.0.0'),
  ROLE: z.enum(['all', 'web', 'worker']).default('all'),
  PUBLIC_URL: z.string().url().default('http://localhost:3000'),
  DATA_DIR: z.string().default('./data'),
  DATABASE_FILE: z.string().optional(),
  SESSION_SECRET: z.string().min(32).optional(),
  ENCRYPTION_KEY: z.string().optional(),
  ENCRYPTION_KEY_PREVIOUS: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DEMO_MODE: bool,
  /** Fake adapter failure injection, e.g. "publish:validation,end:not_found". */
  FAKE_FAIL: z.string().optional(),
  WORKER_CONCURRENCY: num(4),
  STORAGE_DRIVER: z.enum(['local', 'r2']).default('local'),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_PUBLIC_SIGNED_TTL_SEC: num(3600),
  EBAY_ENV: z.enum(['production', 'sandbox']).default('production'),
  EBAY_CLIENT_ID: z.string().optional(),
  EBAY_CLIENT_SECRET: z.string().optional(),
  EBAY_RUNAME: z.string().optional(),
  EBAY_MARKETPLACE_ID: z.string().default('EBAY_US'),
  EBAY_LOCATION_KEY: z.string().default('home'),
  EBAY_DELETION_VERIFICATION_TOKEN: z.string().optional(),
  EBAY_DELETION_ENDPOINT_URL: z.string().optional(),
  ETSY_KEYSTRING: z.string().optional(),
  ETSY_SHARED_SECRET: z.string().optional(),
  ETSY_API_KEY_HEADER: z.enum(['keystring', 'keystring:secret']).default('keystring'),
  SHOPIFY_SHOP_DOMAIN: z.string().optional(),
  SHOPIFY_ADMIN_TOKEN: z.string().optional(),
  SHOPIFY_WEBHOOK_SECRET: z.string().optional(),
  SHOPIFY_API_VERSION: z.string().default('2026-10'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  EMAIL_TEST_SENDER_ALLOW: z.string().optional(),
  REVERB_TOKEN: z.string().optional(),
  DEPOP_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL_MAIN: z.string().default('claude-sonnet-5-5'),
  AI_MODEL_FAST: z.string().default('claude-haiku-5-5'),
  AI_PRICE_MAIN_IN: z.coerce.number().default(3),
  AI_PRICE_MAIN_OUT: z.coerce.number().default(15),
  AI_PRICE_FAST_IN: z.coerce.number().default(1),
  AI_PRICE_FAST_OUT: z.coerce.number().default(5),
  AI_MONTHLY_CAP_USD: z.coerce.number().default(15),
  AI_DEBUG: bool,
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:admin@localhost'),
  SMTP_URL: z.string().optional(),
  DIGEST_TO: z.string().optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM: z.string().optional(),
  SMS_TO: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema> & {
  DATABASE_FILE: string;
  SESSION_SECRET: string;
  ENCRYPTION_KEY: string;
};

/** Secrets that production must provide; development generates and persists them. */
const PROD_REQUIRED = ['SESSION_SECRET', 'ENCRYPTION_KEY', 'PUBLIC_URL'] as const;

/** Variables that must be present together when a feature is enabled. */
const FEATURE_GROUPS: Record<string, string[]> = {
  eBay: ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET', 'EBAY_RUNAME'],
  R2: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'],
  Shopify: ['SHOPIFY_SHOP_DOMAIN', 'SHOPIFY_ADMIN_TOKEN', 'SHOPIFY_WEBHOOK_SECRET'],
  Gmail: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  Etsy: ['ETSY_KEYSTRING', 'ETSY_SHARED_SECRET'],
  Twilio: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'SMS_TO'],
};

function loadDevSecrets(dataDir: string): Record<string, string> {
  const file = path.join(dataDir, '.secrets.json');
  fs.mkdirSync(dataDir, { recursive: true });
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const secrets = {
    SESSION_SECRET: crypto.randomBytes(32).toString('base64url'),
    ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'),
  };
  fs.writeFileSync(file, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  return secrets;
}

export class EnvError extends Error {}

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new EnvError(`Invalid environment:\n${lines.join('\n')}`);
  }
  const e = { ...parsed.data };
  const problems: string[] = [];

  if (e.NODE_ENV === 'production') {
    for (const k of PROD_REQUIRED) if (!source[k]) problems.push(`${k} is required in production`);
  } else if (!e.SESSION_SECRET || !e.ENCRYPTION_KEY) {
    const s =
      e.NODE_ENV === 'test'
        ? {
            SESSION_SECRET: 'test-session-secret-0123456789abcdef',
            ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
          }
        : loadDevSecrets(e.DATA_DIR);
    e.SESSION_SECRET ??= s.SESSION_SECRET;
    e.ENCRYPTION_KEY ??= s.ENCRYPTION_KEY;
  }
  if (e.ENCRYPTION_KEY && Buffer.from(e.ENCRYPTION_KEY, 'base64').length !== 32) {
    problems.push('ENCRYPTION_KEY must be 32 bytes, base64-encoded');
  }
  for (const [feature, keys] of Object.entries(FEATURE_GROUPS)) {
    const set = keys.filter((k) => source[k]);
    if (set.length && set.length < keys.length) {
      problems.push(
        `${feature} is partly configured; missing ${keys.filter((k) => !source[k]).join(', ')}`,
      );
    }
  }
  if (problems.length)
    throw new EnvError(`Configuration problems:\n${problems.map((p) => `  - ${p}`).join('\n')}`);

  return {
    ...e,
    DATABASE_FILE: e.DATABASE_FILE ?? path.join(e.DATA_DIR, 'app.db'),
    SESSION_SECRET: e.SESSION_SECRET!,
    ENCRYPTION_KEY: e.ENCRYPTION_KEY!,
  };
}

export const featureEnabled = (env: Env, feature: keyof typeof FEATURE_GROUPS) =>
  FEATURE_GROUPS[feature]!.every((k) => Boolean(env[k as keyof Env]));
