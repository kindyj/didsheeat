import { createHash, randomBytes } from 'node:crypto';

const HOUR_SECS = 60 * 60;
const DAY_SECS = 24 * HOUR_SECS;

export const TOKEN_LIFETIMES_SECS = {
  sign_up: DAY_SECS,
  password_reset: HOUR_SECS,
  invitation: 7 * DAY_SECS,
  session: 180 * DAY_SECS,
};

/** A new secret to give out, with the hash to store in its place and when it stops working. */
export function createToken(purpose: keyof typeof TOKEN_LIFETIMES_SECS, now_ms: number) {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    token_hash: hashToken(token),
    expires_at_ms: now_ms + TOKEN_LIFETIMES_SECS[purpose] * 1000,
  };
}

/** A token is random and long, so a plain SHA-256 is enough: there is nothing to guess. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
