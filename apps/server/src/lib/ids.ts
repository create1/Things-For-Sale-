import crypto from 'node:crypto';
import { monotonicFactory } from 'ulid';

export const ulid = monotonicFactory();

const BASE32 = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no I, L, O, U, 0, 1 — easy to read aloud
/** Human-friendly SKU, e.g. "LO-7Q2K9D". */
export function newSku(): string {
  const bytes = crypto.randomBytes(6);
  return 'LO-' + Array.from(bytes, (b) => BASE32[b % BASE32.length]).join('');
}
