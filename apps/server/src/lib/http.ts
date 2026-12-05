import type { Logger } from 'pino';
import { AdapterError } from '../adapters/errors';

export interface HttpRequest {
  method?: string;
  url: string;
  headers?: Record<string, string>;
  /** Objects are sent as JSON; strings/Buffers/URLSearchParams/FormData as-is. */
  body?: unknown;
  timeoutMs?: number;
}
export interface HttpResponse<T = unknown> {
  status: number;
  ok: boolean;
  headers: Headers;
  /** Parsed JSON when the response is JSON, otherwise text. */
  body: T;
}

const SECRET_HEADERS =
  /^(authorization|x-api-key|x-shopify-access-token|cookie|x-ebay-api-iaf-token)$/i;
export const redactHeaders = (h: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(h).map(([k, v]) => [k, SECRET_HEADERS.test(k) ? '[redacted]' : v]),
  );

/**
 * Thin fetch wrapper for adapters: 30 s timeout, no retries (the job queue retries),
 * redacted debug logs, and per-host counters. Network failures become retryable AdapterErrors;
 * HTTP error statuses are returned for the adapter's own mapError to classify.
 */
export class HttpClient {
  readonly counters = new Map<string, number>();

  constructor(
    private log: Logger,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async request<T = unknown>(req: HttpRequest): Promise<HttpResponse<T>> {
    const method = req.method ?? 'GET';
    const headers = { ...req.headers };
    let body: RequestInit['body'] | undefined;
    if (req.body !== undefined) {
      if (
        typeof req.body === 'string' ||
        req.body instanceof URLSearchParams ||
        req.body instanceof FormData ||
        Buffer.isBuffer(req.body)
      ) {
        body = req.body as RequestInit['body'];
      } else {
        body = JSON.stringify(req.body);
        headers['content-type'] ??= 'application/json';
      }
    }
    const host = new URL(req.url).host;
    const started = Date.now();
    let res: Response;
    try {
      res = await this.fetchImpl(req.url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(req.timeoutMs ?? 30_000),
      });
    } catch (err) {
      this.count(host, 'network_error');
      const timeout = (err as Error).name === 'TimeoutError';
      throw new AdapterError(
        'retryable',
        timeout ? 'timeout' : 'network',
        `${method} ${host} failed: ${(err as Error).message}`,
      );
    }
    this.count(host, String(res.status));
    const type = res.headers.get('content-type') ?? '';
    const text = await res.text();
    let parsed: unknown = text;
    if (type.includes('json') && text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    this.log.debug(
      {
        method,
        url: req.url.split('?')[0],
        status: res.status,
        ms: Date.now() - started,
        headers: redactHeaders(headers),
      },
      'http',
    );
    return { status: res.status, ok: res.ok, headers: res.headers, body: parsed as T };
  }

  private count(host: string, outcome: string) {
    const k = `${host} ${outcome}`;
    this.counters.set(k, (this.counters.get(k) ?? 0) + 1);
  }
}
