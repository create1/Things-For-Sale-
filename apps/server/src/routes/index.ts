import type { FastifyInstance } from 'fastify';
import type { AppCtx } from '../context';
import { authPlugin } from '../auth/plugin';
import { authRoutes } from './auth';
import { settingsRoutes } from './settings';
import { eventsRoutes } from './events';

/** Registers auth and every feature route. Each feature adds itself here. */
export async function registerRoutes(app: FastifyInstance, ctx: AppCtx) {
  await app.register(authPlugin, { ctx });
  await app.register(authRoutes, { ctx });
  await app.register(settingsRoutes, { ctx });
  await app.register(eventsRoutes, { ctx });
}
