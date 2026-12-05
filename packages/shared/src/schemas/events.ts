/** Server-sent event names and payload shapes (spec §8). */
export type ServerEvent =
  | {
      type: 'listing.updated';
      data: { listingId: string; itemId: string; status: string; stage?: string | null };
    }
  | { type: 'item.updated'; data: { itemId: string } }
  | { type: 'thread.updated'; data: { threadId: string } }
  | { type: 'message.updated'; data: { messageId: string; threadId: string; status: string } }
  | { type: 'offer.updated'; data: { offerId: string } }
  | { type: 'task.created'; data: { taskId: string } }
  | { type: 'task.updated'; data: { taskId: string } }
  | {
      type: 'notification';
      data: { id: string; kind: string; title: string; body: string; url?: string | null };
    }
  | { type: 'connection.updated'; data: { connectionId: string; status: string } }
  | { type: 'job.failed'; data: { jobId: string; type: string } }
  | { type: 'job.done'; data: { jobId: string; type: string } }
  | { type: 'ping'; data: Record<string, never> };

export type ServerEventType = ServerEvent['type'];
