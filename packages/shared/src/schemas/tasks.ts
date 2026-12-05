import { z } from 'zod';
import { TASK_KINDS, TASK_STATUSES } from '../enums';
import { Id, IsoDate } from './common';
export const Task = z.object({
  id: Id,
  kind: z.enum(TASK_KINDS),
  itemId: z.string().nullable(),
  listingId: z.string().nullable(),
  platform: z.string().nullable(),
  title: z.string(),
  detail: z.string().nullable(),
  url: z.string().nullable(),
  status: z.enum(TASK_STATUSES),
  dueAt: z.string().nullable(),
  createdAt: IsoDate,
  doneAt: z.string().nullable(),
});
export type Task = z.infer<typeof Task>;
