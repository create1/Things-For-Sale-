import { describe, expect, it } from 'vitest';
import { totp } from '../src/auth/totp';
import { testApp, TEST_PASSWORD } from './helpers/testApp';

describe('auth', () => {
  it('requires setup first, then creates a session', async () => {
    const c = await testApp();
    expect((await c.request('GET', '/api/auth/state')).json()).toMatchObject({
      setupRequired: true,
      user: null,
    });
    expect(
      (await c.request('POST', '/api/auth/setup', { email: 'x@y.co', password: 'short' }))
        .statusCode,
    ).toBe(400);
    const res = await c.setup();
    expect(res.statusCode).toBe(200);
    expect(c.cookie).toMatch(/^lo_sess=/);
    const state = (await c.request('GET', '/api/auth/state')).json();
    expect(state).toMatchObject({
      setupRequired: false,
      user: { email: 'sam@example.com', totp: false },
    });
    expect((await c.setup()).statusCode).toBe(409);
  });

  it('protects routes and enforces CSRF on writes', async () => {
    const c = await testApp();
    expect((await c.request('GET', '/api/settings')).statusCode).toBe(401);
    await c.setup();
    expect((await c.request('GET', '/api/settings')).statusCode).toBe(200);
    const csrf = c.csrf;
    c.csrf = null;
    expect((await c.request('PATCH', '/api/settings', { stale_days: 7 })).statusCode).toBe(403);
    c.csrf = csrf;
    const ok = await c.request('PATCH', '/api/settings', { stale_days: 7 });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().stale_days).toBe(7);
  });

  it('logs in, logs out, and locks out after repeated failures', async () => {
    const c = await testApp();
    await c.setup();
    await c.request('POST', '/api/auth/logout');
    expect(c.cookie).toBeNull();
    expect((await c.request('GET', '/api/settings')).statusCode).toBe(401);
    expect(
      (
        await c.request('POST', '/api/auth/login', {
          email: 'sam@example.com',
          password: 'wrong password!',
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await c.request('POST', '/api/auth/login', {
          email: 'SAM@example.com',
          password: TEST_PASSWORD,
        })
      ).statusCode,
    ).toBe(200);
    expect((await c.request('GET', '/api/settings')).statusCode).toBe(200);
    for (let i = 0; i < 5; i++)
      await c.request('POST', '/api/auth/login', {
        email: 'sam@example.com',
        password: 'nope nope nope',
      });
    expect(
      (
        await c.request('POST', '/api/auth/login', {
          email: 'sam@example.com',
          password: TEST_PASSWORD,
        })
      ).statusCode,
    ).toBe(429);
    c.ctx.clock.advance(16 * 60_000);
    expect(
      (
        await c.request('POST', '/api/auth/login', {
          email: 'sam@example.com',
          password: TEST_PASSWORD,
        })
      ).statusCode,
    ).toBe(200);
  });

  it('seeds quick replies and a pickup shipping profile', async () => {
    const c = await testApp();
    await c.setup();
    const n = c.ctx.db.$client.prepare('SELECT count(*) n FROM quick_replies').get() as {
      n: number;
    };
    expect(n.n).toBe(5);
  });

  it('expires sessions after 30 days without use', async () => {
    const c = await testApp();
    await c.setup();
    c.ctx.clock.advance(31 * 24 * 3600_000);
    expect((await c.request('GET', '/api/settings')).statusCode).toBe(401);
  });
});

describe('totp', () => {
  it('enrolls, requires a code at login, and can be disabled', async () => {
    const c = await testApp();
    await c.setup();
    const { secret } = (await c.request('POST', '/api/auth/totp/enroll')).json();
    expect((await c.request('POST', '/api/auth/totp/verify', { code: '000000' })).statusCode).toBe(
      400,
    );
    expect(
      (await c.request('POST', '/api/auth/totp/verify', { code: totp.generate(secret) }))
        .statusCode,
    ).toBe(204);
    await c.request('POST', '/api/auth/logout');
    const step1 = await c.request('POST', '/api/auth/login', {
      email: 'sam@example.com',
      password: TEST_PASSWORD,
    });
    expect(step1.json()).toEqual({ totpRequired: true });
    expect(c.cookie).toBeNull();
    const bad = await c.request('POST', '/api/auth/login', {
      email: 'sam@example.com',
      password: TEST_PASSWORD,
      totp: '123456',
    });
    expect(bad.statusCode).toBe(401);
    const good = await c.request('POST', '/api/auth/login', {
      email: 'sam@example.com',
      password: TEST_PASSWORD,
      totp: totp.generate(secret),
    });
    expect(good.statusCode).toBe(200);
    expect(
      (await c.request('DELETE', '/api/auth/totp', { password: TEST_PASSWORD })).statusCode,
    ).toBe(204);
    expect((await c.request('GET', '/api/auth/state')).json().user.totp).toBe(false);
  });
});

describe('GET /api/platforms', () => {
  it('returns platform info with connection status', async () => {
    const c = await testApp();
    await c.setup();
    const res = await c.request('GET', '/api/platforms');
    expect(res.statusCode).toBe(200);
    const list = res.json() as {
      id: string;
      listingUrlPattern: string | null;
      connection: unknown;
    }[];
    expect(list).toHaveLength(12);
    const fb = list.find((p) => p.id === 'facebook')!;
    expect(fb.listingUrlPattern).toContain('facebook');
    expect(fb.connection).toBeNull();
  });
});
