import type { AppCtx } from '../../context';
import type { JobRow } from '../queue';

export interface HandlerCtx extends AppCtx {
  job: JobRow;
  /** Call during long work to keep the lease (worker also does this every 20s). */
  extendLease(): void;
}
export type JobHandler = (h: HandlerCtx) => Promise<Record<string, unknown> | void>;

/** job type → handler. Features register their handlers at boot via registerHandler. */
const handlers = new Map<string, JobHandler>();

export function registerHandler(type: string, handler: JobHandler) {
  handlers.set(type, handler);
}
export function getHandler(type: string): JobHandler | undefined {
  return handlers.get(type);
}
export function handlerTypes(): string[] {
  return [...handlers.keys()];
}

registerHandler('noop', async (h) => ({ echoed: h.job.payload }));
