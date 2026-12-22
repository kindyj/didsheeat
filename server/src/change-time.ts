import type { Clock } from './ports/index.ts';
import { ReplyError } from './reply-error.ts';

const CLOCK_ALLOWANCE_MS = 24 * 60 * 60 * 1000;

/**
 * Answers 400 for a change dated more than a day ahead. The newest change to a row is the one kept,
 * so one from a device with a wrong clock would block every later change until that date.
 */
export function checkChangeTime(clock: Clock, changed_at_ms: number): void {
  if (changed_at_ms <= clock.now().getTime() + CLOCK_ALLOWANCE_MS) return;
  throw new ReplyError(400, "This device's date is wrong. Set it, then try again.");
}
