import type { FastifyInstance } from 'fastify';
import type { AppCtx } from '../context';
import { requireSession } from '../auth/plugin';
import { settingsService } from '../services/settings';

export async function settingsRoutes(app: FastifyInstance, { ctx }: { ctx: AppCtx }) {
  app.get('/api/settings', async (req) => settingsService.get(ctx, requireSession(req).accountId));
  app.patch('/api/settings', async (req) => {
    const s = requireSession(req);
    return settingsService.update(ctx, s.accountId, req.body, `user:${s.userId}`);
  });
}
