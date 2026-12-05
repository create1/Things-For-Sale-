import { z } from 'zod';
export const Id = z.string().min(1).max(64);
export const Cents = z.number().int().min(0);
export const IsoDate = z.string().min(10);
export const Json = z.record(z.string(), z.unknown());
export const ApiErrorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;
export const Page = <T extends z.ZodTypeAny>(item: T, key: string) =>
  z.object({ [key]: z.array(item), cursor: z.string().nullable() });
