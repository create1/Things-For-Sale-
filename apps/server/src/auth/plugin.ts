import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { AppCtx } from '../context';
import { AppError } from '../lib/errors';
import { sessionStore, type SessionInfo, SESSION_TTL_MS } from './sessions';

declare module 'fastify' {
  interface FastifyRequest {
    session: SessionInfo | null;
  }
}

export const cookieName = (secure: boolean) => (secure ? '__Host-lo_sess' : 'lo_sess');

export function setSessionCookie(reply: FastifyReply, ctx: AppCtx, sessionId: string) {
  const secure = ctx.env.PUBLIC_URL.startsWith('https://');
  reply.setCookie(cookieName(secure), sessionId, {
    path: '/',
    httpOnly: true,
    secure,
    sameSite: 'lax',
    signed: true,
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export function clearSessionCookie(reply: FastifyReply, ctx: AppCtx) {
  const secure = ctx.env.PUBLIC_URL.startsWith('https://');
  reply.clearCookie(cookieName(secure), { path: '/', secure, httpOnly: true, sameSite: 'lax' });
}

export function readSessionId(req: FastifyRequest, ctx: AppCtx): string | null {
  const secure = ctx.env.PUBLIC_URL.startsWith('https://');
  const raw = req.cookies[cookieName(secure)];
  if (!raw) return null;
  const un = req.unsignCookie(raw);
  return un.valid ? un.value : null;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Requires a session on every /api route not marked public, and a matching CSRF header on writes. */
export const authPlugin = fp(async (app: FastifyInstance, opts: { ctx: AppCtx }) => {
  app.decorateRequest('session', null);
  app.addHook('onRequest', async (req) => {
    const id = readSessionId(req, opts.ctx);
    req.session = id ? sessionStore.get(opts.ctx, id) : null;
  });
  app.addHook('preHandler', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    if (req.routeOptions.config?.public) return;
    if (!req.session) throw new AppError(401, 'unauthenticated', 'Please sign in');
    if (!SAFE_METHODS.has(req.method)) {
      const header = req.headers['x-csrf-token'];
      if (header !== req.session.csrfToken)
        throw new AppError(
          403,
          'csrf_failed',
          'Your session token is missing or stale. Reload the page.',
        );
    }
  });
});

/** Narrow a request to an authenticated session (use inside non-public handlers). */
export function requireSession(req: FastifyRequest): SessionInfo {
  if (!req.session) throw new AppError(401, 'unauthenticated', 'Please sign in');
  return req.session;
}
