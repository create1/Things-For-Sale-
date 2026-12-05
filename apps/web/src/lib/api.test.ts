import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, setCsrfToken, setUnauthorizedHandler } from './api';

const seen: { method: string; csrf: string | null }[] = [];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Minimal route table standing in for the server. */
const fakeFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = String(input);
  const method = init.method ?? 'GET';
  const headers = new Headers(init.headers);
  if (url === '/api/auth/state')
    return json({
      setupRequired: false,
      user: { email: 'a@b.c', totp: false },
      csrfToken: 'tok-1',
    });
  if (url === '/api/settings' && method === 'PATCH') {
    seen.push({ method, csrf: headers.get('x-csrf-token') });
    return json({ ok: true });
  }
  if (url === '/api/items' && method === 'POST')
    return json(
      {
        error: {
          code: 'validation',
          message: 'Check the highlighted fields',
          fields: { title: 'Required' },
        },
      },
      400,
    );
  if (url === '/api/items')
    return json({ error: { code: 'unauthenticated', message: 'Please sign in' } }, 401);
  throw new Error(`unhandled ${method} ${url}`);
};

beforeAll(() => vi.stubGlobal('fetch', fakeFetch));
beforeEach(() => {
  seen.length = 0;
  setCsrfToken(null);
});
afterAll(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('fetches the CSRF token once and attaches it to writes', async () => {
    await api.patch('/api/settings', { a: 1 });
    await api.patch('/api/settings', { a: 2 });
    expect(seen).toEqual([
      { method: 'PATCH', csrf: 'tok-1' },
      { method: 'PATCH', csrf: 'tok-1' },
    ]);
  });

  it('maps error bodies to ApiError with field errors', async () => {
    setCsrfToken('x');
    const err = (await api.post('/api/items', {}).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.fields).toEqual({ title: 'Required' });
  });

  it('calls the unauthorized handler on 401', async () => {
    const fn = vi.fn();
    setUnauthorizedHandler(fn);
    await expect(api.get('/api/items')).rejects.toMatchObject({ status: 401 });
    expect(fn).toHaveBeenCalledOnce();
  });
});
