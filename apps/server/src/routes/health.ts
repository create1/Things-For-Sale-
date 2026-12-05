import type { FastifyInstance } from 'fastify';
import { VERSION } from '@listonce/shared';

export interface HealthProbe {
  db(): boolean;
  workerLastBeatAt(): string | null;
}

export async function healthRoutes(app: FastifyInstance, opts: { probe: HealthProbe }) {
  app.get('/api/health', { config: { public: true } }, async (_req, reply) => {
    let db = false;
    try {
      db = opts.probe.db();
    } catch {
      db = false;
    }
    const lastBeatAt = opts.probe.workerLastBeatAt();
    const ok = db;
    return reply.code(ok ? 200 : 503).send({ ok, db, worker: { lastBeatAt }, version: VERSION });
  });
}
