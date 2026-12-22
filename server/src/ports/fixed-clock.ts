import type { Clock } from './clock.ts';

/** A clock for tests, stopped at the given UTC instant. */
export function fixedClock(instant: string): Clock {
  return { now: () => new Date(instant) };
}

/** A clock for tests, which stands still until it is moved. */
export function movableClock(instant: string): Clock & { advance(by_ms: number): void } {
  let now_ms = new Date(instant).getTime();
  return {
    now: () => new Date(now_ms),
    advance(by_ms) {
      now_ms += by_ms;
    },
  };
}
