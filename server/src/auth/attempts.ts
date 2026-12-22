import type { Clock } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { visitorNetwork, type Visitor } from './visitor-address.ts';

const MINUTE_SECS = 60;
const HOUR_SECS = 60 * MINUTE_SECS;

/** How many attempts of each kind one visitor address may make in a window, successful or not. */
export const ATTEMPT_LIMITS = {
  sign_in: { max_attempts: 20, window_secs: 15 * MINUTE_SECS },
  sign_up: { max_attempts: 5, window_secs: HOUR_SECS },
  password_reset: { max_attempts: 10, window_secs: HOUR_SECS },
  invitation: { max_attempts: 10, window_secs: HOUR_SECS },
};

export type AttemptKind = keyof typeof ATTEMPT_LIMITS;
/** Counts an attempt, or answers 429 when the visitor has none left. */
export type CountAttempt = (kind: AttemptKind, visitor: Visitor) => void;

const CLEAN_EVERY_MS = MINUTE_SECS * 1000;

/** Counts are kept in memory, so no address is stored. */
export function attemptCounter({
  clock,
  visitor_header,
}: {
  clock: Clock;
  visitor_header?: string | undefined;
}): CountAttempt {
  const windows = new Map<string, { attempts: number; ends_at_ms: number }>();
  let clean_at_ms = 0;

  function dropEndedWindows(now_ms: number) {
    if (now_ms < clean_at_ms) return;
    clean_at_ms = now_ms + CLEAN_EVERY_MS;
    for (const [key, { ends_at_ms }] of windows) if (ends_at_ms <= now_ms) windows.delete(key);
  }

  return (kind, visitor) => {
    const now_ms = clock.now().getTime();
    dropEndedWindows(now_ms);
    const { max_attempts, window_secs } = ATTEMPT_LIMITS[kind];
    const key = `${kind} ${visitorNetwork(visitor, visitor_header)}`;
    const open_window = windows.get(key);

    if (!open_window || open_window.ends_at_ms <= now_ms) {
      windows.set(key, { attempts: 1, ends_at_ms: now_ms + window_secs * 1000 });
      return;
    }
    if (open_window.attempts >= max_attempts) {
      const retry_after_secs = Math.ceil((open_window.ends_at_ms - now_ms) / 1000);
      throw new ReplyError(429, 'Too many attempts. Wait a while and try again.', retry_after_secs);
    }
    open_window.attempts += 1;
  };
}
