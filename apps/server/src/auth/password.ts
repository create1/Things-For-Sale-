import { hash, verify } from '@node-rs/argon2';

// argon2id, m=64MB, t=3, p=1 (spec §12.1). Algorithm 2 = Argon2id.
const OPTS = { memoryCost: 65536, timeCost: 3, parallelism: 1, algorithm: 2 } as const;
// Tests use cheap params to stay fast; the hash string records its params so verify works either way.
const TEST_OPTS = { memoryCost: 1024, timeCost: 1, parallelism: 1, algorithm: 2 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, process.env.NODE_ENV === 'test' ? TEST_OPTS : OPTS);
}
export async function verifyPassword(hashStr: string, password: string): Promise<boolean> {
  try {
    return await verify(hashStr, password);
  } catch {
    return false;
  }
}
