import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import type { AppCtx } from '../context';
import { connections } from '../db/schema';
import { requireSession } from '../auth/plugin';
import type { AdapterRegistry } from '../adapters/registry';

export async function platformsRoutes(
  app: FastifyInstance,
  opts: { ctx: AppCtx; registry: AdapterRegistry },
) {
  const { ctx, registry } = opts;
  app.get('/api/platforms', async (req) => {
    const { accountId } = requireSession(req);
    const conns = ctx.db
      .select()
      .from(connections)
      .where(eq(connections.accountId, accountId))
      .all();
    return registry
      .list({ includeFake: ctx.env.DEMO_MODE || ctx.env.NODE_ENV === 'test' })
      .map(({ info }) => {
        const conn = conns.find((c) => c.platform === info.id);
        return {
          ...info,
          listingUrlPattern: info.listingUrlPattern?.source ?? null,
          connection: conn
            ? {
                id: conn.id,
                status: conn.status,
                displayName: conn.displayName,
                lastSyncAt: conn.lastSyncAt,
              }
            : null,
        };
      });
  });
}
