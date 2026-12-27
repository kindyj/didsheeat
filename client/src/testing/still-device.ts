import type { Device } from '@/device';

/** When the clock of a screen under test stands at first. */
export const OPENED_AT_MS = Date.parse('2026-01-02T03:10:00Z');

/** A device, in UTC unless told otherwise, whose clock moves only when told to, and whose ids count up. */
export function stillDevice(utc_offset_mins = 0): Device & { passTime(duration_ms: number): void } {
  let now_ms = OPENED_AT_MS;
  let ids_made = 0;
  const ticks = new Set<() => void>();
  return {
    nowMs: () => now_ms,
    utcOffsetMinsAt: () => utc_offset_mins,
    every(_period_ms, tick) {
      ticks.add(tick);
      return () => {
        ticks.delete(tick);
      };
    },
    makeId() {
      ids_made += 1;
      return `00000000-0000-4000-8000-${String(ids_made).padStart(12, '0')}`;
    },
    passTime(duration_ms) {
      now_ms += duration_ms;
      for (const tick of [...ticks]) tick();
    },
  };
}
