import {
  feedingAmountOn,
  type FeedingSchedule,
  type FeedingScheduleWrite,
} from '@didsheeat/shared';

import { dayOf, type OffsetAt } from '@/days';
import { ShownError } from '@/ui';

const FIRST_FEEDINGS = 8;

type Settled = Omit<FeedingScheduleWrite, 'utc_offset_mins' | 'updated_at_ms'>;

/** A feeding schedule as it is being changed. An amount nobody has chosen yet is undefined. */
export type ScheduleDraft = Omit<Settled, 'volume_ml' | 'step_volume_ml'> & {
  volume_ml: number | undefined;
  step_volume_ml: number | undefined;
};

/** What stands on the screen at first: the schedule with today's amount, or a baby's first. */
export function draftOf(
  schedule: FeedingSchedule | undefined,
  now_ms: number,
  offsetAt: OffsetAt,
): ScheduleDraft {
  return {
    volume_ml: schedule && feedingAmountOn(schedule, dayOf(now_ms, offsetAt)),
    // The instant it was right at. A schedule saved after midnight must not lose that day's step.
    set_at_ms: now_ms,
    step_volume_ml: schedule?.step_volume_ml,
    step_weekdays: schedule?.step_weekdays ?? [],
    maximum_volume_ml: schedule?.maximum_volume_ml ?? null,
    is_paused: schedule?.is_paused ?? false,
    feedings_per_day: schedule?.feedings_per_day ?? FIRST_FEEDINGS,
  };
}

/** What is wrong with two numbers that are each right alone. */
export function clashWords({ volume_ml, maximum_volume_ml }: ScheduleDraft): string | undefined {
  if (volume_ml === undefined || maximum_volume_ml === null) return undefined;
  if (maximum_volume_ml >= volume_ml) return undefined;
  return 'The maximum in one bottle is less than the amount in each bottle now.';
}

/** Everything that is needed to save. Throws words for the caregiver when something is not there. */
export function readDraft(draft: ScheduleDraft): Settled {
  const { volume_ml, step_volume_ml, step_weekdays } = draft;
  if (volume_ml === undefined) throw new ShownError('Choose how much is in each bottle.');
  if (step_weekdays.length === 0) throw new ShownError('Choose the days it goes up.');
  if (step_volume_ml === undefined) {
    throw new ShownError('Choose how much each bottle goes up by.');
  }
  const clash = clashWords(draft);
  if (clash) throw new ShownError(clash);
  return { ...draft, volume_ml, step_volume_ml };
}

export interface NextRise {
  day_number: number;
  volume_ml: number;
  /** Whether the day is a week after the amount was set, and so has the same weekday. */
  is_in_a_week: boolean;
}

/** The first rise after the day the amount was set, or `none` when it has nowhere to go. */
export function nextRise(draft: ScheduleDraft, offsetAt: OffsetAt): NextRise | 'none' | undefined {
  const { volume_ml, step_volume_ml, step_weekdays, set_at_ms } = draft;
  if (volume_ml === undefined || step_volume_ml === undefined) return undefined;
  if (step_weekdays.length === 0) return undefined;
  const set_on = dayOf(set_at_ms, offsetAt);
  const utc_offset_mins = offsetAt(set_at_ms);
  const schedule = { ...draft, volume_ml, step_volume_ml, utc_offset_mins, is_paused: false };
  for (let days_ahead = 1; days_ahead <= 7; days_ahead += 1) {
    const risen_ml = feedingAmountOn(schedule, set_on + days_ahead);
    if (risen_ml > volume_ml) {
      const is_in_a_week = days_ahead === 7;
      return { day_number: set_on + days_ahead, volume_ml: risen_ml, is_in_a_week };
    }
  }
  return 'none';
}
