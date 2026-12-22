import { clockText, dayOf, instantOf, type OffsetAt } from './days.ts';

/** A day and a time as a caregiver is choosing them. */
export interface When {
  day_number: number;
  time_text: string;
  /** What this was made from, seconds and all. It holds until the day or the time is changed. */
  original: { at_ms: number; day_number: number; time_text: string };
}

export function whenAt(at_ms: number, offsetAt: OffsetAt): When {
  const written = { day_number: dayOf(at_ms, offsetAt), time_text: clockText(at_ms, offsetAt) };
  return { ...written, original: { at_ms, ...written } };
}

/** The instant chosen, or nothing when the time cannot be read. */
export function readWhen(when: When, offsetAt: OffsetAt): number | undefined {
  const { day_number, time_text, original } = when;
  if (day_number === original.day_number && time_text === original.time_text) return original.at_ms;
  const minute = readMinuteOfDay(time_text);
  return minute === undefined ? undefined : instantOf(day_number, minute, offsetAt);
}

/** The same moment some minutes later, or earlier when they are negative. */
export function movedWhen(when: When, minutes: number, offsetAt: OffsetAt): When {
  const at_ms = readWhen(when, offsetAt);
  return at_ms === undefined ? when : whenAt(at_ms + minutes * 60_000, offsetAt);
}

/**
 * Reads `3:10 pm`, `310pm`, `3 pm`, `15:10` and `03:10`. A time such as `3:10` could be either half
 * of the day, so it is not read at all.
 */
function readMinuteOfDay(time_text: string): number | undefined {
  const parts = /^(\d{1,2}?)(?::?([0-5]\d))?\s*(?:([ap])\.?m\.?)?$/i.exec(time_text.trim());
  if (!parts) return undefined;
  const [, hour_text = '', minute_text, half] = parts;
  const hour = Number(hour_text);
  const minute = Number(minute_text ?? 0);

  if (half !== undefined) {
    if (hour < 1 || hour > 12) return undefined;
    return ((hour % 12) + (half.toLowerCase() === 'p' ? 12 : 0)) * 60 + minute;
  }
  const is_24_hour = hour_text.startsWith('0') || (hour > 12 && hour < 24);
  return minute_text !== undefined && is_24_hour ? hour * 60 + minute : undefined;
}
