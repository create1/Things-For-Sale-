import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { EventBus, bus } from '../src/events/bus';
import { accountsRepo } from '../src/db/repo/accounts';
import { testApp } from './helpers/testApp';

describe('event bus', () => {
  it('replays per account and reports gaps beyond the ring', () => {
    const b = new EventBus();
    b.publish('a', { type: 'item.updated', data: { itemId: '1' } });
    b.publish('b', { type: 'item.updated', data: { itemId: '2' } });
    b.publish('a', { type: 'item.updated', data: { itemId: '3' } });
    expect(b.since('a', 1)!.map((e) => e.id)).toEqual([3]);
    for (let i = 0; i < EventBus.RING_SIZE; i++) b.publish('a', { type: 'ping', data: {} });
    expect(b.since('a', 1)).toBeNull();
    expect(b.since('a', b.lastId)).toEqual([]);
  });
});

function readSse(
  port: number,
  cookie: string,
  headers: Record<string, string> = {},
): Promise<{ chunks: string[]; close(): void; status: number }> {
  return new Promise((resolve, reject) => {
    const req = http.get({ port, path: '/api/events', headers: { cookie, ...headers } }, (res) => {
      const chunks: string[] = [];
      res.setEncoding('utf8');
      res.on('data', (c: string) => chunks.push(c));
      resolve({ chunks, status: res.statusCode!, close: () => req.destroy() });
    });
    req.on('error', reject);
  });
}
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('GET /api/events', () => {
  it('requires a session', async () => {
    const c = await testApp();
    expect((await c.request('GET', '/api/events')).statusCode).toBe(401);
  });

  it('streams live events for the account and replays from Last-Event-ID', async () => {
    const c = await testApp();
    await c.setup();
    const accountId = accountsRepo.list(c.ctx)[0]!.id;
    await c.app.listen({ port: 0, host: '127.0.0.1' });
    const port = (c.app.server.address() as AddressInfo).port;

    const before = bus.publish(accountId, { type: 'item.updated', data: { itemId: 'old' } });
    const s = await readSse(port, c.cookie!, { 'last-event-id': String(before.id - 1) });
    expect(s.status).toBe(200);
    bus.publish(accountId, { type: 'thread.updated', data: { threadId: 't1' } });
    bus.publish('someone-else', { type: 'item.updated', data: { itemId: 'secret' } });
    await tick();
    const text = s.chunks.join('');
    expect(text).toContain('data: {"itemId":"old"}');
    expect(text).toContain('event: thread.updated');
    expect(text).not.toContain('secret');
    s.close();
    await c.app.close();
  });
});
