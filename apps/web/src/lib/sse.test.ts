import { describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { connectEvents } from './sse';

class FakeES {
  static CLOSED = 2;
  static last: FakeES;
  readyState = 1;
  listeners = new Map<string, (e: MessageEvent) => void>();
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeES.last = this;
  }
  addEventListener(t: string, fn: (e: MessageEvent) => void) {
    this.listeners.set(t, fn);
  }
  close() {
    this.readyState = 2;
  }
  emit(t: string, data: unknown) {
    this.listeners.get(t)?.(new MessageEvent(t, { data: JSON.stringify(data) }));
  }
}

describe('connectEvents', () => {
  it('invalidates queries by event type and reconnects with backoff', () => {
    vi.useFakeTimers();
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const onEvent = vi.fn();
    const stop = connectEvents(qc, {
      EventSourceImpl: FakeES as unknown as typeof EventSource,
      onEvent,
    });
    const first = FakeES.last;
    first.emit('thread.updated', { threadId: 't1' });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['threads'] });
    expect(onEvent).toHaveBeenCalledWith('thread.updated', { threadId: 't1' });

    first.readyState = FakeES.CLOSED;
    first.onerror?.();
    vi.advanceTimersByTime(1000);
    expect(FakeES.last).not.toBe(first);
    FakeES.last.onopen?.();
    expect(spy).toHaveBeenLastCalledWith(); // full refetch after a gap
    stop();
    vi.useRealTimers();
  });
});
