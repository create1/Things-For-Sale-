import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Crypto, safeEqual, sha256Hex } from './crypto';

const k1 = crypto.randomBytes(32).toString('base64');
const k2 = crypto.randomBytes(32).toString('base64');

describe('crypto', () => {
  it('round-trips and uses a fresh IV', () => {
    const c = new Crypto(k1);
    const a = c.encrypt('secret-token');
    const b = c.encrypt('secret-token');
    expect(a).not.toBe(b);
    expect(a.startsWith('v1:')).toBe(true);
    expect(c.decrypt(a)).toBe('secret-token');
    expect(c.decryptJson(c.encryptJson({ x: 1 }))).toEqual({ x: 1 });
  });
  it('rejects tampered ciphertext', () => {
    const c = new Crypto(k1);
    const parts = c.encrypt('hello').split(':');
    parts[2] = Buffer.from(
      'x' + Buffer.from(parts[2]!, 'base64url').toString('latin1').slice(1),
      'latin1',
    ).toString('base64url');
    expect(() => c.decrypt(parts.join(':'))).toThrow();
  });
  it('falls back to the previous key during rotation', () => {
    const old = new Crypto(k1).encrypt('v');
    const rotated = new Crypto(k2, k1);
    expect(rotated.decrypt(old)).toBe('v');
    expect(rotated.needsRotation(old)).toBe(true);
    expect(rotated.needsRotation(rotated.encrypt('v'))).toBe(false);
    expect(() => new Crypto(k2).decrypt(old)).toThrow();
  });
  it('helpers', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(sha256Hex('a')).toHaveLength(64);
  });
});
