import crypto from 'node:crypto';

/**
 * AES-256-GCM encryption for credentials at rest (spec §12.1).
 * Format: v1:<iv b64url>:<ciphertext b64url>:<tag b64url>. A random 12-byte IV per record.
 */
export class Crypto {
  private key: Buffer;
  private previous?: Buffer;

  constructor(keyB64: string, previousB64?: string) {
    this.key = Crypto.decodeKey(keyB64);
    if (previousB64) this.previous = Crypto.decodeKey(previousB64);
  }

  static decodeKey(b64: string): Buffer {
    const k = Buffer.from(b64, 'base64');
    if (k.length !== 32) throw new Error('Encryption key must be 32 bytes');
    return k;
  }

  encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      'v1',
      iv.toString('base64url'),
      ct.toString('base64url'),
      tag.toString('base64url'),
    ].join(':');
  }

  decrypt(payload: string): string {
    try {
      return Crypto.decryptWith(this.key, payload);
    } catch (e) {
      if (this.previous) return Crypto.decryptWith(this.previous, payload);
      throw e;
    }
  }

  /** True if the payload can be read only with the previous key (needs re-encryption). */
  needsRotation(payload: string): boolean {
    try {
      Crypto.decryptWith(this.key, payload);
      return false;
    } catch {
      return true;
    }
  }

  encryptJson(value: unknown): string {
    return this.encrypt(JSON.stringify(value));
  }
  decryptJson<T>(payload: string): T {
    return JSON.parse(this.decrypt(payload)) as T;
  }

  private static decryptWith(key: Buffer, payload: string): string {
    const [v, ivB, ctB, tagB] = payload.split(':');
    if (v !== 'v1' || !ivB || !ctB || !tagB) throw new Error('Unsupported ciphertext format');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ctB, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}

export const sha256Hex = (data: string | Buffer) =>
  crypto.createHash('sha256').update(data).digest('hex');
export const hmacSha256 = (key: string | Buffer, data: string | Buffer) =>
  crypto.createHmac('sha256', key).update(data).digest();

/** Constant-time comparison that tolerates different lengths. */
export function safeEqual(a: string | Buffer, b: string | Buffer): boolean {
  const ab = Buffer.isBuffer(a) ? a : Buffer.from(a);
  const bb = Buffer.isBuffer(b) ? b : Buffer.from(b);
  if (ab.length !== bb.length) {
    crypto.timingSafeEqual(ab, ab);
    return false;
  }
  return crypto.timingSafeEqual(ab, bb);
}

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
