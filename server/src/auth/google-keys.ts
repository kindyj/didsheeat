import { createPublicKey, type KeyObject } from 'node:crypto';

import type { Clock, Google } from '../ports/index.ts';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** However little Google allows, or however many unknown keys are asked for. */
const MIN_FETCH_GAP_MS = MINUTE_MS;
/** However long Google allows, so that a key it withdraws is dropped the next day at the latest. */
const LONGEST_KEPT_MS = DAY_MS;

export type FindGoogleKey = (kid: string) => Promise<KeyObject | undefined>;

/**
 * Finds the key Google signed with, by its `kid`. The key set is kept in memory while Google allows,
 * and asked for again early only for a key it does not hold, since Google may have added one.
 */
export function googleKeys({ google, clock }: { google: Google; clock: Clock }): FindGoogleKey {
  let keys = new Map<string, KeyObject>();
  let ask_after_ms = 0;
  let is_stale_at_ms = 0;
  let asking: Promise<void> | undefined;

  async function askGoogle() {
    const key_set = await google.fetchKeySet();
    const now_ms = clock.now().getTime();
    keys = new Map(
      key_set.keys.map(({ kid, n, e }) => [
        kid,
        createPublicKey({ key: { kty: 'RSA', n, e }, format: 'jwk' }),
      ]),
    );
    ask_after_ms = now_ms + MIN_FETCH_GAP_MS;
    is_stale_at_ms = now_ms + Math.min(key_set.max_age_secs * 1000, LONGEST_KEPT_MS);
  }

  return async (kid) => {
    const now_ms = clock.now().getTime();
    const is_known = keys.has(kid) && now_ms < is_stale_at_ms;
    if (!is_known && now_ms >= ask_after_ms) {
      asking ??= askGoogle().finally(() => {
        asking = undefined;
      });
      await asking;
    }
    return keys.get(kid);
  };
}
