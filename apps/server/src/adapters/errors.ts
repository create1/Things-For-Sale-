export type AdapterErrorKind =
  | 'retryable'
  | 'rate_limited'
  | 'auth'
  | 'validation'
  | 'policy'
  | 'not_found'
  | 'conflict'
  | 'fatal';

/** Every adapter maps platform failures to one of these kinds (spec §7.2). */
export class AdapterError extends Error {
  constructor(
    public kind: AdapterErrorKind,
    public code: string,
    message: string,
    public retryAfterSec?: number,
    public field?: string,
  ) {
    super(message);
    this.name = 'AdapterError';
  }
}

export const isAdapterError = (e: unknown): e is AdapterError => e instanceof AdapterError;

/** Map an HTTP status to a default kind when the platform gives nothing more specific. */
export function kindForStatus(status: number): AdapterErrorKind {
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'retryable';
  if (status >= 400) return 'validation';
  return 'fatal';
}
