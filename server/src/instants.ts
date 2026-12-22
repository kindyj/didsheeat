import type { Clock } from './ports/index.ts';
import { ReplyError } from './reply-error.ts';

const CLOCK_ALLOWANCE_MS = 24 * 60 * 60 * 1000;

/**
 * Answers 400 when any of the instants a device sent is more than a day ahead. The newest change to
 * a row is the one kept, so one dated far ahead would block every later change until that date.
 */
export function checkInstants(clock: Clock, ...instants_ms: number[]): void {
  if (Math.max(...instants_ms) <= clock.now().getTime() + CLOCK_ALLOWANCE_MS) return;
  throw new ReplyError(
    400,
    "That time is more than a day ahead. Check this device's date, then try again.",
  );
}
