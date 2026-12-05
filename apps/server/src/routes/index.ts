import type { FastifyInstance } from 'fastify';
import type { AppCtx } from '../context';
import { authPlugin } from '../auth/plugin';
import { authRoutes } from './auth';
import { settingsRoutes } from './settings';
import { eventsRoutes } from './events';
import { platformsRoutes } from './platforms';
import { AdapterRegistry } from '../adapters/registry';

/** Registers auth and every feature route. Each feature adds itself here. */
export async function registerRoutes(
  app: FastifyInstance,
  ctx: AppCtx,
  registry = new AdapterRegistry(),
) {
  await app.register(authPlugin, { ctx });
  await app.register(authRoutes, { ctx });
  await app.register(settingsRoutes, { ctx });
  await app.register(eventsRoutes, { ctx });
  await app.register(platformsRoutes, { ctx, registry });
}
