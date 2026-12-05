import type { QueryClient } from '@tanstack/react-query';
import type { ServerEventType } from '@listonce/shared';

/** Which cached queries each server event makes stale. */
export const INVALIDATIONS: Partial<Record<ServerEventType | 'resync', string[][]>> = {
  'listing.updated': [['items'], ['listings'], ['home']],
  'item.updated': [['items'], ['home']],
  'thread.updated': [['threads'], ['home']],
  'message.updated': [['threads']],
  'offer.updated': [['offers'], ['threads'], ['home']],
  'task.created': [['tasks'], ['home']],
  'task.updated': [['tasks'], ['home']],
  'connection.updated': [['connections'], ['platforms'], ['home']],
  'job.failed': [['home'], ['activity']],
};

export interface SseOptions {
  url?: string;
  onEvent?: (type: string, data: unknown) => void;
  onStatus?: (s: 'open' | 'reconnecting') => void;
  EventSourceImpl?: typeof EventSource;
}

/**
 * Subscribes to /api/events. EventSource resends Last-Event-ID itself on its own retries;
 * if the browser gives up (CLOSED), we reconnect with exponential backoff up to 30 s and
 * refetch everything, since events may have been missed.
 */
export function connectEvents(qc: QueryClient, opts: SseOptions = {}): () => void {
  const ES = opts.EventSourceImpl ?? EventSource;
  let es: EventSource | null = null;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const handle = (type: string) => (ev: MessageEvent<string>) => {
    let data: unknown = null;
    try {
      data = JSON.parse(ev.data);
    } catch {
      /* ignore malformed */
    }
    for (const key of INVALIDATIONS[type as ServerEventType] ?? [])
      void qc.invalidateQueries({ queryKey: key });
    if (type === 'resync') void qc.invalidateQueries();
    opts.onEvent?.(type, data);
  };

  const open = () => {
    es = new ES(opts.url ?? '/api/events', { withCredentials: true });
    for (const type of [...Object.keys(INVALIDATIONS), 'notification', 'resync'])
      es.addEventListener(type, handle(type) as EventListener);
    es.onopen = () => {
      if (attempt > 0) void qc.invalidateQueries();
      attempt = 0;
      opts.onStatus?.('open');
    };
    es.onerror = () => {
      opts.onStatus?.('reconnecting');
      if (es?.readyState === ES.CLOSED && !closed) {
        es.close();
        const delay = Math.min(30_000, 1000 * 2 ** attempt++);
        timer = setTimeout(open, delay);
      }
    };
  };
  open();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    es?.close();
  };
}
