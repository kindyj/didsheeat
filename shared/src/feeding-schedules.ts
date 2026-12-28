import { z } from 'zod';

import {
  deviceMadeIdSchema,
  instantMsSchema,
  LARGEST_VOLUME_ML,
  utcOffsetMinsSchema,
  volumeMlSchema,
} from './entries.ts';

/** In the order of `Date.getUTCDay()`. */
export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

const everyFeedingSchedule = z.object({
  /** The feeding amount at `set_at_ms`. What it is on a later day is `feedingAmountOn`. */
  volume_ml: volumeMlSchema,
  step_volume_ml: volumeMlSchema,
  step_weekdays: z
    .array(z.enum(WEEKDAYS))
    .min(1)
    .refine((weekdays) => new Set(weekdays).size === weekdays.length, 'Name each weekday once'),
  /** Null for none. */
  maximum_volume_ml: volumeMlSchema.nullable(),
  is_paused: z.boolean(),
  /** How many feedings a day the caregiver plans for. */
  feedings_per_day: z.int().min(1).max(24),
  set_at_ms: instantMsSchema,
  /** The offset of the device it was set on, so that the day it was set is the caregiver's. */
  utc_offset_mins: utcOffsetMinsSchema,
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
});

/** `PUT /api/feeding-schedules/:id`, by the id of the baby, which creates or replaces. */
export const feedingScheduleWriteSchema = everyFeedingSchedule.refine(
  ({ volume_ml, maximum_volume_ml }) =>
    maximum_volume_ml === null || maximum_volume_ml >= volume_ml,
  { path: ['maximum_volume_ml'], message: 'Must not be less than the amount' },
);

/** A baby has one at most. */
export const feedingScheduleSchema = everyFeedingSchedule.extend({ baby_id: deviceMadeIdSchema });

/** `GET /api/feeding-schedules`: those of every baby in the household. */
export const feedingScheduleListSchema = z.object({
  feeding_schedules: z.array(feedingScheduleSchema),
});

export type Weekday = (typeof WEEKDAYS)[number];
export type FeedingScheduleWrite = z.infer<typeof feedingScheduleWriteSchema>;
export type FeedingSchedule = z.infer<typeof feedingScheduleSchema>;
export type FeedingScheduleList = z.infer<typeof feedingScheduleListSchema>;

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** 1 January 1970, the day numbered 0, was a Thursday. */
const FIRST_WEEKDAY = WEEKDAYS.indexOf('thursday');

/**
 * The feeding amount on a day of the caregiver's, counted from 1 January 1970 by their own clock. It
 * goes up on each step weekday after the day it was set, and stops at the maximum, or at the most a
 * bottle can hold.
 */
export function feedingAmountOn(schedule: DatedSchedule, day_number: number): number {
  const { volume_ml, step_volume_ml, step_weekdays, maximum_volume_ml, is_paused } = schedule;
  if (is_paused) return volume_ml;
  const set_on = Math.floor((schedule.set_at_ms + schedule.utc_offset_mins * MINUTE_MS) / DAY_MS);
  // For a caregiver further west it can still be the day before.
  const last_day = Math.max(day_number, set_on);
  const step_count = step_weekdays
    .map((weekday) => countUntil(weekday, last_day) - countUntil(weekday, set_on))
    .reduce((sum, count) => sum + count, 0);
  return Math.min(volume_ml + step_count * step_volume_ml, maximum_volume_ml ?? LARGEST_VOLUME_ML);
}

/** How often a weekday has come by the end of a day, up to a constant that a difference drops. */
function countUntil(weekday: Weekday, day_number: number): number {
  return Math.floor((day_number + FIRST_WEEKDAY - WEEKDAYS.indexOf(weekday)) / 7);
}

type DatedSchedule = Omit<FeedingSchedule, 'baby_id' | 'updated_at_ms'>;

/** The daily amount on a day of the caregiver's: that day's feeding amount in every feeding. */
export function dailyVolumeMlOn(schedule: DatedSchedule, day_number: number): number {
  return feedingAmountOn(schedule, day_number) * schedule.feedings_per_day;
}

/**
 * The next bottle: the share of the daily amount for the time since the last feeding, whatever its
 * length, up to the most a bottle can hold. With no feeding to count from it is the feeding amount.
 */
export function nextBottleVolumeMl(
  schedule: DatedSchedule,
  day_number: number,
  since_last_feeding_ms: number | undefined,
): number {
  if (since_last_feeding_ms === undefined) return feedingAmountOn(schedule, day_number);
  const share_of_day = Math.max(since_last_feeding_ms, 0) / DAY_MS;
  const volume_ml = Math.round(dailyVolumeMlOn(schedule, day_number) * share_of_day);
  return Math.min(volume_ml, LARGEST_VOLUME_ML);
}
