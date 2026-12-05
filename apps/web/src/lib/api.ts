/** Typed fetch wrapper: same-origin cookies, CSRF header on writes, errors as ApiError (spec T-013). */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let csrfToken: string | null = null;
export const setCsrfToken = (t: string | null) => {
  csrfToken = t;
};

/** Called when any request comes back 401, so the shell can route to /login. */
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn;
};

export interface AuthState {
  setupRequired: boolean;
  user: { email: string; totp: boolean } | null;
  csrfToken: string | null;
}

async function ensureCsrf() {
  if (csrfToken) return;
  const state = await request<AuthState>('GET', '/api/auth/state');
  csrfToken = state.csrfToken;
}

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts: { signal?: AbortSignal } = {},
): Promise<T> {
  const write = method !== 'GET' && method !== 'HEAD';
  if (write && !path.startsWith('/api/auth/setup') && !path.startsWith('/api/auth/login'))
    await ensureCsrf();
  const headers: Record<string, string> = { accept: 'application/json' };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (write && csrfToken) headers['x-csrf-token'] = csrfToken;

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: payload,
      credentials: 'same-origin',
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'network', 'You’re offline. We’ll retry when you’re back.');
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = res.headers.get('content-type')?.includes('json')
    ? await res.json()
    : await res.text();
  if (!res.ok) {
    const err = (
      data as { error?: { code?: string; message?: string; fields?: Record<string, string> } }
    )?.error;
    if (res.status === 401 && path !== '/api/auth/login') {
      csrfToken = null;
      onUnauthorized?.();
    }
    throw new ApiError(
      res.status,
      err?.code ?? 'http_error',
      err?.message ?? `Request failed (${res.status})`,
      err?.fields,
    );
  }
  const token = (data as { csrfToken?: string } | null)?.csrfToken;
  if (token) csrfToken = token;
  return data as T;
}

export const api = {
  get: <T>(path: string, opts?: { signal?: AbortSignal }) =>
    request<T>('GET', path, undefined, opts),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};
