import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/** What a hash costs: 32 MiB for each one running. A stored hash names its own, so this can rise. */
const COST = { N: 2 ** 15, r: 8, p: 3 };
const SALT_BYTES = 16;
const KEY_BYTES = 32;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, COST);
  return formatHash(salt, key);
}

/** A hash for an account without a password: no password is known to match it, and none is stored. */
export function hashWithNoPassword(): string {
  return formatHash(randomBytes(SALT_BYTES), randomBytes(KEY_BYTES));
}

/**
 * With no hash, because no caregiver has the address, this does the same work before saying no, so
 * that the time taken is the same.
 */
export async function isPasswordCorrect(
  password: string,
  password_hash: string | undefined,
): Promise<boolean> {
  const { cost, salt, key } = parseHash(password_hash ?? HASH_OF_NOTHING);
  const matches = timingSafeEqual(await deriveKey(password, salt, cost), key);
  return matches && password_hash !== undefined;
}

const HASH_OF_NOTHING = hashWithNoPassword();

function formatHash(salt: Buffer, key: Buffer): string {
  const { N, r, p } = COST;
  return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
}

function parseHash(password_hash: string) {
  const [, N, r, p, salt = '', key = ''] = password_hash.split('$');
  return {
    cost: { N: Number(N), r: Number(r), p: Number(p) },
    salt: Buffer.from(salt, 'base64'),
    key: Buffer.from(key, 'base64'),
  };
}

function deriveKey(password: string, salt: Buffer, cost: typeof COST): Promise<Buffer> {
  // Node refuses to run at its default ceiling, which is exactly what this cost needs.
  const maxmem = 2 * 128 * cost.N * cost.r;
  return new Promise((resolve, reject) => {
    // Devices differ in how they compose an accented letter. NFKC makes them one.
    scrypt(password.normalize('NFKC'), salt, KEY_BYTES, { ...cost, maxmem }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}
