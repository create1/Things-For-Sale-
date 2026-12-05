import { z } from 'zod';
import { CONDITIONS, MESSAGE_INTENTS, SCAM_REASONS } from '../enums';
import { Cents } from './common';

export const ListingDraft = z.object({
  title: z.string().max(80),
  description: z.string().max(3000),
  condition: z.enum(CONDITIONS),
  brand: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  category: z.string(),
  aspects: z.record(z.string(), z.string()),
  tags: z.array(z.string()).max(10),
  visibleDefects: z.array(z.string()).optional(),
  confidence: z.object({
    title: z.number().optional(),
    condition: z.number().optional(),
    brand: z.number().optional(),
    category: z.number().optional(),
  }),
  ebayCategories: z
    .array(z.object({ id: z.string(), name: z.string(), path: z.string() }))
    .optional(),
});
export type ListingDraft = z.infer<typeof ListingDraft>;

export const PriceSuggestion = z.object({
  lowCents: Cents,
  midCents: Cents,
  highCents: Cents,
  minSuggestionCents: Cents,
  source: z.enum(['ebay_active', 'ai_estimate']),
  reasoning: z.string().optional(),
  comps: z.array(z.object({ title: z.string(), priceCents: Cents, url: z.string() })),
});
export type PriceSuggestion = z.infer<typeof PriceSuggestion>;

export const Classification = z.object({
  intent: z.enum(MESSAGE_INTENTS),
  offerCents: Cents.nullable().optional(),
  scamReason: z.enum(SCAM_REASONS).nullable().optional(),
  confidence: z.number().min(0).max(1),
});
export type Classification = z.infer<typeof Classification>;
