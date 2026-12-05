import { z } from 'zod';
import { CONDITIONS, ETSY_ELIGIBILITY, ITEM_STATUSES } from '../enums';
import { Cents, Id, IsoDate } from './common';
import { Listing } from './listings';

export const Dims = z.object({
  l: z.number().int().positive(),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
});

const itemFields = {
  title: z.string().trim().min(1).max(200),
  description: z.string().max(20_000).default(''),
  priceCents: Cents,
  minPriceCents: Cents.nullable().optional(),
  costCents: Cents.nullable().optional(),
  quantity: z.number().int().min(0).default(1),
  condition: z.enum(CONDITIONS).default('used_good'),
  brand: z.string().max(100).nullable().optional(),
  model: z.string().max(100).nullable().optional(),
  categoryInternal: z.string().max(100).nullable().optional(),
  aspects: z.record(z.string(), z.string()).default({}),
  weightGrams: z.number().int().positive().nullable().optional(),
  dims: Dims.nullable().optional(),
  shippingProfileId: Id.nullable().optional(),
  etsyEligibility: z.enum(ETSY_ELIGIBILITY).nullable().optional(),
  storageLocation: z.string().max(200).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  notes: z.string().max(5_000).default(''),
};

export const ItemCreate = z.object(itemFields);
export type ItemCreate = z.input<typeof ItemCreate>;
export const ItemPatch = z.object(itemFields).partial();
export type ItemPatch = z.input<typeof ItemPatch>;

export const Photo = z.object({
  id: Id,
  position: z.number().int(),
  width: z.number().int(),
  height: z.number().int(),
  thumbUrl: z.string(),
  fullUrl: z.string(),
});
export type Photo = z.infer<typeof Photo>;

export const ItemOverride = z.object({
  platform: z.string(),
  title: z.string().max(200).nullable().optional(),
  description: z.string().max(20_000).nullable().optional(),
  priceCents: Cents.nullable().optional(),
  categoryId: z.string().max(64).nullable().optional(),
  aspects: z.record(z.string(), z.string()).nullable().optional(),
  extra: z.record(z.string(), z.unknown()).default({}),
});
export type ItemOverride = z.infer<typeof ItemOverride>;

export const ItemSummary = z.object({
  id: Id,
  sku: z.string(),
  title: z.string(),
  priceCents: Cents,
  quantity: z.number().int(),
  condition: z.enum(CONDITIONS),
  status: z.enum(ITEM_STATUSES),
  coverThumbUrl: z.string().nullable(),
  listings: z.array(z.object({ platform: z.string(), status: z.string() })),
  tags: z.array(z.string()),
  updatedAt: IsoDate,
  createdAt: IsoDate,
});
export type ItemSummary = z.infer<typeof ItemSummary>;

export const Item = ItemSummary.extend({
  description: z.string(),
  minPriceCents: Cents.nullable(),
  costCents: Cents.nullable(),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  categoryInternal: z.string().nullable(),
  aspects: z.record(z.string(), z.string()),
  weightGrams: z.number().int().nullable(),
  dims: Dims.nullable(),
  shippingProfileId: z.string().nullable(),
  etsyEligibility: z.enum(ETSY_ELIGIBILITY).nullable(),
  storageLocation: z.string().nullable(),
  notes: z.string(),
  revision: z.number().int(),
  pendingBuyer: z.string().nullable(),
  pendingUntil: z.string().nullable(),
  listedAt: z.string().nullable(),
  soldAt: z.string().nullable(),
  photos: z.array(Photo),
  overrides: z.array(ItemOverride),
  listingDetails: z.array(Listing),
});
export type Item = z.infer<typeof Item>;

export const BulkOp = z.object({
  ids: z.array(Id).min(1).max(500),
  op: z.enum([
    'price_set',
    'price_pct',
    'price_delta',
    'tags_add',
    'tags_remove',
    'shipping',
    'archive',
  ]),
  value: z.union([z.number(), z.string(), z.array(z.string())]).optional(),
});
export type BulkOp = z.infer<typeof BulkOp>;
