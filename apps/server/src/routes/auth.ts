import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppCtx } from '../context';
import { users } from '../db/schema';
import { AppError } from '../lib/errors';
import { verifyPassword } from '../auth/password';
import { sessionStore } from '../auth/sessions';
import { totp } from '../auth/totp';
import {
  clearSessionCookie,
  readSessionId,
  requireSession,
  setSessionCookie,
} from '../auth/plugin';
import { onboarding } from '../services/onboarding';
import { audit } from '../services/audit';

const Credentials = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(12, 'Use at least 12 characters').max(200),
});
const Login = z.object({
  email: z.string().trim().max(200),
  password: z.string().max(200),
  totp: z.string().optional(),
});

/** Per-email lockout: 5 failures in 15 minutes locks for the rest of the window (spec §12.1). */
class Lockout {
  private failures = new Map<string, number[]>();
  constructor(
    private ctx: AppCtx,
    private max = 5,
    private windowMs = 15 * 60_000,
  ) {}
  private recent(key: string) {
    const now = this.ctx.clock.now().getTime();
    const list = (this.failures.get(key) ?? []).filter((t) => now - t < this.windowMs);
    this.failures.set(key, list);
    return list;
  }
  locked(key: string) {
    return this.recent(key).length >= this.max;
  }
  fail(key: string) {
    this.recent(key).push(this.ctx.clock.now().getTime());
  }
  reset(key: string) {
    this.failures.delete(key);
  }
}

export async function authRoutes(app: FastifyInstance, { ctx }: { ctx: AppCtx }) {
  const lockout = new Lockout(ctx);
  const authLimit = { rateLimit: { max: 10, timeWindow: '1 minute' } };

  app.get('/api/auth/state', { config: { public: true } }, async (req) => {
    const setupRequired = !onboarding.hasUser(ctx);
    const s = req.session;
    return {
      setupRequired,
      user: s ? { email: s.email, totp: s.totpEnabled } : null,
      csrfToken: s?.csrfToken ?? null,
    };
  });

  app.post('/api/auth/setup', { config: { public: true, ...authLimit } }, async (req, reply) => {
    if (onboarding.hasUser(ctx))
      throw new AppError(409, 'already_setup', 'This app already has an owner. Sign in instead.');
    const { email, password } = Credentials.parse(req.body);
    const { user } = await onboarding.createOwner(ctx, email, password);
    const s = sessionStore.create(ctx, user.id, req.headers['user-agent']);
    setSessionCookie(reply, ctx, s.id);
    return { ok: true, csrfToken: s.csrfToken };
  });

  app.post('/api/auth/login', { config: { public: true, ...authLimit } }, async (req, reply) => {
    const body = Login.parse(req.body);
    const email = body.email.toLowerCase();
    if (lockout.locked(email))
      throw new AppError(429, 'locked', 'Too many attempts. Try again in 15 minutes.');
    const user = ctx.db.select().from(users).where(eq(users.email, email)).get();
    const ok = user
      ? await verifyPassword(user.passwordHash, body.password)
      : await verifyPassword('$argon2id$invalid', body.password);
    if (!user || !ok) {
      lockout.fail(email);
      throw new AppError(401, 'invalid_credentials', 'Email or password is incorrect.');
    }
    if (user.totpSecretEnc) {
      if (!body.totp) return { totpRequired: true };
      if (!totp.verify(ctx.crypto.decrypt(user.totpSecretEnc), body.totp)) {
        lockout.fail(email);
        throw new AppError(
          401,
          'invalid_totp',
          'That code didn’t work. Check your authenticator app.',
        );
      }
    }
    lockout.reset(email);
    const s = sessionStore.create(ctx, user.id, req.headers['user-agent']);
    setSessionCookie(reply, ctx, s.id);
    audit(ctx, user.accountId, `user:${user.id}`, 'auth.login', 'user', user.id);
    return { ok: true, csrfToken: s.csrfToken };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const id = readSessionId(req, ctx);
    if (id) sessionStore.delete(ctx, id);
    clearSessionCookie(reply, ctx);
    return reply.code(204).send();
  });

  app.post('/api/auth/totp/enroll', async (req) => {
    const s = requireSession(req);
    if (s.totpEnabled) throw new AppError(409, 'totp_enabled', 'Two-factor is already on.');
    const secret = totp.generateSecret();
    // Held in the session-bound pending slot until verified.
    pendingTotp.set(s.sessionId, secret);
    return { otpauthUrl: totp.otpauthUrl(s.email, secret), secret };
  });

  app.post('/api/auth/totp/verify', async (req, reply) => {
    const s = requireSession(req);
    const { code } = z.object({ code: z.string() }).parse(req.body);
    const secret = pendingTotp.get(s.sessionId);
    if (!secret) throw new AppError(400, 'no_enrollment', 'Start two-factor setup first.');
    if (!totp.verify(secret, code))
      throw new AppError(400, 'invalid_totp', 'That code didn’t work. Try the newest one.');
    ctx.db
      .update(users)
      .set({ totpSecretEnc: ctx.crypto.encrypt(secret) })
      .where(eq(users.id, s.userId))
      .run();
    pendingTotp.delete(s.sessionId);
    audit(ctx, s.accountId, `user:${s.userId}`, 'auth.totp_enable', 'user', s.userId);
    return reply.code(204).send();
  });

  app.delete('/api/auth/totp', async (req, reply) => {
    const s = requireSession(req);
    const { password } = z.object({ password: z.string() }).parse(req.body);
    const user = ctx.db.select().from(users).where(eq(users.id, s.userId)).get();
    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      throw new AppError(401, 'invalid_credentials', 'Password is incorrect.');
    }
    ctx.db.update(users).set({ totpSecretEnc: null }).where(eq(users.id, s.userId)).run();
    audit(ctx, s.accountId, `user:${s.userId}`, 'auth.totp_disable', 'user', s.userId);
    return reply.code(204).send();
  });
}

const pendingTotp = new Map<string, string>();
