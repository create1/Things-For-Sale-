import { z } from 'zod';
import { PAYMENT_METHODS, SALE_STATUSES } from '../enums';
import { Cents, Id, IsoDate } from './common';

export const MarkSold = z.object({
  platform: z.string().min(1),
  priceCents: Cents,
  quantity: z.number().int().min(1).default(1),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  buyerName: z.string().max(100).optional(),
  soldAt: IsoDate.optional(),
  shippingCostCents: Cents.optional(),
});
export type MarkSold = z.input<typeof MarkSold>;

export const Hold = z.object({
  buyerName: z.string().trim().min(1).max(100),
  until: IsoDate.optional(),
});

export const Sale = z.object({
  id: Id,
  itemId: Id,
  listingId: z.string().nullable(),
  platform: z.string(),
  externalOrderId: z.string().nullable(),
  quantity: z.number().int(),
  priceCents: Cents,
  shippingChargedCents: Cents,
  feesCents: Cents.nullable(),
  feesEstimated: z.boolean(),
  shippingCostCents: Cents,
  paymentMethod: z.string().nullable(),
  buyerName: z.string().nullable(),
  status: z.enum(SALE_STATUSES),
  soldAt: IsoDate,
});
export type Sale = z.infer<typeof Sale>;
