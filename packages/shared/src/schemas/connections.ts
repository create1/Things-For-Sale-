import { z } from 'zod';
import { CONNECTION_STATUSES } from '../enums';
import { Id } from './common';

export const Capabilities = z.object({
  listings: z.object({
    create: z.boolean(),
    revise: z.boolean(),
    end: z.boolean(),
    pause: z.boolean(),
    photos: z.boolean(),
  }),
  messages: z.object({
    read: z.boolean(),
    reply: z.boolean(),
    channel: z.enum(['api', 'email', 'manual']),
  }),
  offers: z.object({ read: z.boolean(), respond: z.boolean() }),
  orders: z.object({ read: z.boolean(), webhook: z.boolean() }),
  importListings: z.boolean(),
  limits: z.object({
    titleMax: z.number().int(),
    descriptionMax: z.number().int(),
    photosMax: z.number().int(),
  }),
});
export type Capabilities = z.infer<typeof Capabilities>;

export const PlatformInfo = z.object({
  id: z.string(),
  name: z.string(),
  monogram: z.string(),
  mode: z.enum(['api', 'assisted']),
  tier: z.enum(['A', 'B', 'C', 'D', 'E']),
  auth: z.enum(['oauth2', 'oauth2_pkce', 'token', 'none']),
  createUrl: z.string().optional(),
  capabilities: Capabilities,
  connection: z
    .object({ id: Id, status: z.enum(CONNECTION_STATUSES), displayName: z.string().nullable() })
    .nullable()
    .optional(),
  available: z.boolean(),
});
export type PlatformInfo = z.infer<typeof PlatformInfo>;

export const Connection = z.object({
  id: Id,
  platform: z.string(),
  status: z.enum(CONNECTION_STATUSES),
  displayName: z.string().nullable(),
  scopes: z.array(z.string()),
  accessExpiresAt: z.string().nullable(),
  refreshExpiresAt: z.string().nullable(),
  lastError: z.string().nullable(),
  lastSyncAt: z.string().nullable(),
  config: z.record(z.string(), z.unknown()),
});
export type Connection = z.infer<typeof Connection>;
