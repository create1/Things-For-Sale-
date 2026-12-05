import { z } from 'zod';
import { LISTING_MODES, LISTING_STATUSES } from '../enums';
import { Id, IsoDate } from './common';

export const Listing = z.object({
  id: Id,
  itemId: Id,
  platform: z.string(),
  mode: z.enum(LISTING_MODES),
  status: z.enum(LISTING_STATUSES),
  externalId: z.string().nullable(),
  url: z.string().nullable(),
  publishedRevision: z.number().int().nullable(),
  lastErrorCode: z.string().nullable(),
  lastError: z.string().nullable(),
  stage: z.string().nullable().optional(),
  liveAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  updatedAt: IsoDate,
});
export type Listing = z.infer<typeof Listing>;

export const ListingEvent = z.object({
  id: Id,
  listingId: Id,
  fromStatus: z.string().nullable(),
  toStatus: z.string(),
  reason: z.string().nullable(),
  detail: z.string().nullable(),
  createdAt: IsoDate,
});
export type ListingEvent = z.infer<typeof ListingEvent>;

export const ValidationIssue = z.object({
  field: z.string(),
  severity: z.enum(['error', 'warning']),
  code: z.string(),
  message: z.string(),
});
export type ValidationIssue = z.infer<typeof ValidationIssue>;

export const AssistedField = z.object({
  key: z.enum(['title', 'price', 'description', 'category', 'condition', 'location']),
  label: z.string(),
  value: z.string(),
});
export const AssistedListing = z.object({
  fields: z.array(AssistedField),
  photosMax: z.number().int(),
  createUrl: z.string(),
  tips: z.array(z.string()),
});
export type AssistedListing = z.infer<typeof AssistedListing>;

export const PublishRequest = z.object({ platforms: z.array(z.string()).min(1) });
export const MarkLive = z.object({ url: z.string().url().max(2000).nullable().optional() });
