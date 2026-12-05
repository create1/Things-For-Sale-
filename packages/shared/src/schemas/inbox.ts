import { z } from 'zod';
import {
  MESSAGE_DIRECTIONS,
  MESSAGE_INTENTS,
  MESSAGE_STATUSES,
  OFFER_STATUSES,
  THREAD_CHANNELS,
  THREAD_STATUSES,
} from '../enums';
import { Cents, Id, IsoDate } from './common';

export const Message = z.object({
  id: Id,
  threadId: Id,
  direction: z.enum(MESSAGE_DIRECTIONS),
  body: z.string(),
  status: z.enum(MESSAGE_STATUSES),
  auto: z.boolean(),
  intent: z.enum(MESSAGE_INTENTS).nullable(),
  error: z.string().nullable(),
  sentAt: IsoDate,
});
export type Message = z.infer<typeof Message>;

export const ThreadSummary = z.object({
  id: Id,
  platform: z.string(),
  channel: z.enum(THREAD_CHANNELS),
  status: z.enum(THREAD_STATUSES),
  contactName: z.string().nullable(),
  itemId: z.string().nullable(),
  itemTitle: z.string().nullable(),
  subject: z.string().nullable(),
  unreadCount: z.number().int(),
  needsReply: z.boolean(),
  scamFlag: z.string().nullable(),
  lastMessageAt: IsoDate,
  lastSnippet: z.string().nullable(),
  hasOffer: z.boolean(),
});
export type ThreadSummary = z.infer<typeof ThreadSummary>;

export const Offer = z.object({
  id: Id,
  listingId: Id,
  threadId: z.string().nullable(),
  amountCents: Cents,
  buyerMessage: z.string().nullable(),
  status: z.enum(OFFER_STATUSES),
  counterCents: Cents.nullable(),
  expiresAt: z.string().nullable(),
  createdAt: IsoDate,
});
export type Offer = z.infer<typeof Offer>;

export const Thread = ThreadSummary.extend({
  messages: z.array(Message),
  offers: z.array(Offer),
  otherThreadsForItem: z.array(
    z.object({ id: Id, platform: z.string(), contactName: z.string().nullable() }),
  ),
});
export type Thread = z.infer<typeof Thread>;

export const ManualThreadCreate = z.object({
  platform: z.string(),
  itemId: Id.nullable().optional(),
  contactName: z.string().trim().min(1).max(100),
  messages: z
    .array(
      z.object({
        direction: z.enum(MESSAGE_DIRECTIONS),
        body: z.string().trim().min(1).max(10_000),
        sentAt: IsoDate.optional(),
      }),
    )
    .min(1),
});
export const SendMessage = z.object({ body: z.string().trim().min(1).max(10_000) });
export const OfferRespond = z.object({
  action: z.enum(['accept', 'decline', 'counter']),
  amountCents: Cents.optional(),
  message: z.string().max(1000).optional(),
});

export const QuickReply = z.object({
  id: Id,
  label: z.string(),
  body: z.string(),
  position: z.number().int(),
});
export type QuickReply = z.infer<typeof QuickReply>;
export const QuickReplyInput = z.object({
  label: z.string().trim().min(1).max(60),
  body: z.string().trim().min(1).max(2000),
});

export const AutopilotRule = z.object({
  id: Id,
  name: z.string(),
  triggerIntent: z.enum(['availability_check', 'sold_item_inquiry', 'lowball_offer']),
  condition: z.record(z.string(), z.unknown()),
  replyTemplate: z.string(),
  enabled: z.boolean(),
  firedCount: z.number().int(),
});
export type AutopilotRule = z.infer<typeof AutopilotRule>;
