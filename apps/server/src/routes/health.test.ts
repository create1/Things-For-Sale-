import { describe, expect, it } from 'vitest';
import { buildApp } from '../app';
import { EnvError, parseEnv } from '../env';
import { createLogger } from '../lib/logger';

const env = parseEnv({ NODE_ENV: 'test' });

describe('health', () => {
  it('reports ok with version', async () => {
    const app = await buildApp({
      env,
      logger: createLogger('silent'),
      probe: { db: () => true, workerLastBeatAt: () => null },
    });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, db: true, worker: { lastBeatAt: null } });
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });
  it('returns 503 when the db probe fails', async () => {
    const app = await buildApp({
      env,
      logger: createLogger('silent'),
      probe: {
        db: () => {
          throw new Error('x');
        },
        workerLastBeatAt: () => null,
      },
    });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(503);
  });
  it('unknown api routes return the error shape', async () => {
    const app = await buildApp({
      env,
      logger: createLogger('silent'),
      probe: { db: () => true, workerLastBeatAt: () => null },
    });
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('not_found');
  });
});

describe('env', () => {
  it('lists missing production secrets', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(EnvError);
    try {
      parseEnv({ NODE_ENV: 'production' });
    } catch (e) {
      expect((e as Error).message).toContain('SESSION_SECRET is required');
      expect((e as Error).message).toContain('ENCRYPTION_KEY is required');
    }
  });
  it('flags partly configured features', () => {
    expect(() => parseEnv({ NODE_ENV: 'test', EBAY_CLIENT_ID: 'x' })).toThrow(
      /eBay is partly configured/,
    );
  });
  it('rejects a short encryption key', () => {
    expect(() => parseEnv({ NODE_ENV: 'test', ENCRYPTION_KEY: 'abc' })).toThrow(/32 bytes/);
  });
});
