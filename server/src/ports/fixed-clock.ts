import type { Clock } from './clock.ts';

/** A clock for tests, stopped at the given UTC instant. */
export function fixedClock(instant: string): Clock {
  return { now: () => new Date(instant) };
}
