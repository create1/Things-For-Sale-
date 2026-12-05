import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../../src/app';
import { parseEnv } from '../../src/env';
import { createLogger } from '../../src/lib/logger';
import { openDb } from '../../src/db/client';
import { fixedClock } from '../../src/lib/time';
import { Crypto } from '../../src/lib/crypto';
import { registerRoutes } from '../../src/routes';
import type { AppCtx } from '../../src/context';

export const TEST_PASSWORD = 'correct horse battery';

export function testCtx(
  envOverrides: Record<string, string> = {},
): AppCtx & { clock: ReturnType<typeof fixedClock> } {
  const env = parseEnv({ NODE_ENV: 'test', ...envOverrides });
  return {
    env,
    db: openDb(':memory:'),
    clock: fixedClock('2026-12-05T10:00:00Z'),
    crypto: new Crypto(env.ENCRYPTION_KEY),
    log: createLogger('silent'),
  };
}

export interface TestClient {
  app: FastifyInstance;
  ctx: ReturnType<typeof testCtx>;
  cookie: string | null;
  csrf: string | null;
  request(
    method: string,
    url: string,
    body?: unknown,
    headers?: Record<string, string>,
  ): Promise<LightMyRequestResponse>;
  setup(email?: string, password?: string): Promise<LightMyRequestResponse>;
}

export async function testApp(envOverrides: Record<string, string> = {}): Promise<TestClient> {
  const ctx = testCtx(envOverrides);
  const app = await buildApp({
    env: ctx.env,
    logger: ctx.log,
    probe: { db: () => true, workerLastBeatAt: () => null },
    register: (a) => registerRoutes(a, ctx),
  });
  const client: TestClient = {
    app,
    ctx,
    cookie: null,
    csrf: null,
    async request(method, url, body, headers = {}) {
      const res = await app.inject({
        method: method as 'GET',
        url,
        payload: body as object | undefined,
        headers: {
          ...(client.cookie ? { cookie: client.cookie } : {}),
          ...(client.csrf ? { 'x-csrf-token': client.csrf } : {}),
          ...headers,
        },
      });
      const set = res.headers['set-cookie'];
      const first = Array.isArray(set) ? set[0] : set;
      if (first)
        client.cookie =
          first.includes('Max-Age=0') || first.includes('Expires=Thu, 01 Jan 1970')
            ? null
            : first.split(';')[0]!;
      const json = res.headers['content-type']?.includes('json')
        ? (res.json() as { csrfToken?: string })
        : null;
      if (json?.csrfToken) client.csrf = json.csrfToken;
      return res;
    },
    setup(email = 'sam@example.com', password = TEST_PASSWORD) {
      return client.request('POST', '/api/auth/setup', { email, password });
    },
  };
  return client;
}
