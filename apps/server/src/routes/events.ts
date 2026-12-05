import type { FastifyInstance } from 'fastify';
import type { AppCtx } from '../context';
import { bus as defaultBus, type BusEntry, type EventBus } from '../events/bus';
import { requireSession } from '../auth/plugin';

const PING_MS = 25_000;

function frame(e: BusEntry) {
  return `id: ${e.id}\nevent: ${e.event.type}\ndata: ${JSON.stringify(e.event.data)}\n\n`;
}

export async function eventsRoutes(
  app: FastifyInstance,
  opts: { ctx: AppCtx; bus?: EventBus; pingMs?: number },
) {
  const bus = opts.bus ?? defaultBus;
  const open = new Set<() => void>();
  app.addHook('onClose', async () => {
    for (const end of [...open]) end();
  });
  app.get('/api/events', async (req, reply) => {
    const { accountId } = requireSession(req);
    const raw = reply.raw;
    reply.hijack();
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    raw.write('retry: 3000\n\n');

    const header =
      req.headers['last-event-id'] ?? (req.query as { lastEventId?: string }).lastEventId;
    const lastId = Number(header);
    if (header !== undefined && Number.isFinite(lastId)) {
      const missed = bus.since(accountId, lastId);
      // Too old to replay: tell the client to refetch everything.
      if (missed === null) raw.write(`id: ${bus.lastId}\nevent: resync\ndata: {}\n\n`);
      else for (const e of missed) raw.write(frame(e));
    }

    const unsub = bus.subscribe(accountId, (e) => raw.write(frame(e)));
    const ping = setInterval(() => raw.write(`event: ping\ndata: {}\n\n`), opts.pingMs ?? PING_MS);
    const close = () => {
      clearInterval(ping);
      unsub();
      open.delete(end);
    };
    const end = () => {
      close();
      raw.end();
    };
    open.add(end);
    req.raw.on('close', close);
  });
}
