import { feedingAmountOn, type FeedingSchedule } from '@didsheeat/shared';

import { clockText, dayOf, weekdayName, type OffsetAt } from '@/days';
import { elapsedText } from '@/entries';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const NO_BREAK_SPACE = '\u00a0';

export interface NextFeeding {
  due_at_ms: number;
  /** The feeding amount of the caregiver's day it is due on, which may be tomorrow's. */
  volume_ml: number;
}

export function nextFeedingAfter(
  schedule: FeedingSchedule,
  last_fed_at_ms: number,
  offsetAt: OffsetAt,
): NextFeeding {
  const due_at_ms = last_fed_at_ms + Math.round(DAY_MS / schedule.feedings_per_day);
  return { due_at_ms, volume_ml: feedingAmountOn(schedule, dayOf(due_at_ms, offsetAt)) };
}

export function isDue(due_at_ms: number, now_ms: number): boolean {
  return now_ms >= due_at_ms;
}

/**
 * Such as `at 6:10 pm, in 1 h`, and `was due at 6:10 pm` from then on, with the weekday once that is
 * another day. Where it does not fit on one line it breaks after the time of day, not within how
 * long it is.
 */
export function dueText(due_at_ms: number, now_ms: number, offsetAt: OffsetAt): string {
  const clock = clockText(due_at_ms, offsetAt);
  if (isDue(due_at_ms, now_ms)) {
    const due_day = dayOf(due_at_ms, offsetAt);
    const is_today = due_day === dayOf(now_ms, offsetAt);
    return is_today ? `was due at ${clock}` : `was due ${weekdayName(due_day)} at ${clock}`;
  }
  // Between the minutes a clock shows, so that it agrees with the time beside it.
  const minutes = Math.floor(due_at_ms / MINUTE_MS) - Math.floor(now_ms / MINUTE_MS);
  const wait = `in ${elapsedText(Math.max(minutes, 1) * MINUTE_MS)}`;
  return `at ${clock}, ${wait.replaceAll(' ', NO_BREAK_SPACE)}`;
}
