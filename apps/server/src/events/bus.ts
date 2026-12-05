import { EventEmitter } from 'node:events';
import type { ServerEvent } from '@listonce/shared';

export interface BusEntry {
  id: number;
  accountId: string;
  event: ServerEvent;
}

/**
 * In-process event bus (spec §4.2). Keeps the last 500 events so a reconnecting
 * SSE client can replay from Last-Event-ID. Events from a separate worker process
 * (ROLE=worker) don't reach this bus; the UI refetches on reconnect instead.
 */
export class EventBus {
  static readonly RING_SIZE = 500;
  private seq = 0;
  private ring: BusEntry[] = [];
  private emitter = new EventEmitter().setMaxListeners(0);

  publish(accountId: string, event: ServerEvent): BusEntry {
    const entry = { id: ++this.seq, accountId, event };
    this.ring.push(entry);
    if (this.ring.length > EventBus.RING_SIZE) this.ring.shift();
    this.emitter.emit('event', entry);
    return entry;
  }

  /** Entries after `lastId` for this account, or null if the gap is too old to replay. */
  since(accountId: string, lastId: number): BusEntry[] | null {
    const oldest = this.ring[0]?.id ?? this.seq + 1;
    if (lastId < oldest - 1) return null;
    return this.ring.filter((e) => e.id > lastId && e.accountId === accountId);
  }

  subscribe(accountId: string, fn: (e: BusEntry) => void): () => void {
    const h = (e: BusEntry) => e.accountId === accountId && fn(e);
    this.emitter.on('event', h);
    return () => this.emitter.off('event', h);
  }

  get lastId() {
    return this.seq;
  }
}

export const bus = new EventBus();
