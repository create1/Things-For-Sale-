import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import type { Env } from './env';
import type { Logger } from './lib/logger';
import { AppError, zodFields } from './lib/errors';
import { healthRoutes, type HealthProbe } from './routes/health';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Route needs no session (auth, health, webhooks). */
    public?: boolean;
  }
}

export interface AppDeps {
  env: Env;
  logger: Logger;
  probe: HealthProbe;
  /** Registers feature routes; kept as a hook so tests can build a bare app. */
  register?: (app: FastifyInstance) => Promise<void>;
}

export const CSP_DIRECTIVES = {
  defaultSrc: ["'self'"],
  imgSrc: [
    "'self'",
    'data:',
    'blob:',
    'https://*.r2.cloudflarestorage.com',
    'https://i.ebayimg.com',
  ],
  connectSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'", "'unsafe-inline'"],
  fontSrc: ["'self'", 'data:'],
  frameAncestors: ["'none'"],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
  workerSrc: ["'self'"],
  manifestSrc: ["'self'"],
};

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { env } = deps;
  const app = Fastify({
    loggerInstance: deps.logger as unknown as FastifyBaseLogger,
    trustProxy: env.NODE_ENV === 'production',
    bodyLimit: 1024 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: { directives: CSP_DIRECTIVES },
    crossOriginEmbedderPolicy: false,
  });
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    allowList: env.NODE_ENV === 'test' ? () => true : undefined,
  });
  await app.register(cookie, { secret: env.SESSION_SECRET });
  await app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024, files: 10 } });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) {
      return reply
        .code(err.status)
        .send({ error: { code: err.code, message: err.message, fields: err.fields } });
    }
    if (err instanceof ZodError) {
      return reply
        .code(400)
        .send({
          error: {
            code: 'validation_failed',
            message: 'Some fields are invalid',
            fields: zodFields(err),
          },
        });
    }
    const e = err as { statusCode?: number; code?: string; message: string };
    if (e.statusCode && e.statusCode < 500) {
      return reply
        .code(e.statusCode)
        .send({ error: { code: e.code ?? 'bad_request', message: e.message } });
    }
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send({ error: { code: 'internal', message: 'Something went wrong' } });
  });

  await app.register(healthRoutes, { probe: deps.probe });
  if (deps.register) await deps.register(app);

  // Serve the built web app (apps/server/public) with SPA fallback.
  const publicDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
  if (fs.existsSync(path.join(publicDir, 'index.html'))) {
    await app.register(fastifyStatic, { root: publicDir, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (
        req.method === 'GET' &&
        !req.url.startsWith('/api/') &&
        !req.url.startsWith('/webhooks/')
      ) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: { code: 'not_found', message: 'Route not found' } });
    });
  } else {
    app.setNotFoundHandler((_req, reply) =>
      reply.code(404).send({ error: { code: 'not_found', message: 'Route not found' } }),
    );
  }
  return app;
}
