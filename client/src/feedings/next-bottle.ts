import {
  dailyVolumeMlOn,
  feedingAmountOn,
  nextBottleVolumeMl,
  type Feeding,
  type FeedingSchedule,
} from '@didsheeat/shared';

import { volumeText, type DisplayUnits } from '@/units';

const COUNTED_DAYS = [1, 2, 3];

/** The next bottle at an instant, counted from the last of the feedings, the earliest first. */
export function nextBottleAt(
  schedule: FeedingSchedule,
  feedings: Feeding[],
  now_ms: number,
  day_number: number,
): number {
  const last = feedings.at(-1);
  return nextBottleVolumeMl(schedule, day_number, last && now_ms - last.occurred_at_ms);
}

/** Such as `480 ml a day in 8 feedings`, which is the daily amount. */
export function dailyAmountText(
  schedule: FeedingSchedule,
  day_number: number,
  units: DisplayUnits,
): string {
  const { feedings_per_day } = schedule;
  const feedings = feedings_per_day === 1 ? '1 feeding' : `${feedings_per_day} feedings`;
  return `${volumeText(dailyVolumeMlOn(schedule, day_number), units)} a day in ${feedings}`;
}

/** Such as `60 ml, 480 ml a day in 8 feedings`: the feeding amount, and the daily amount. */
export function feedingAmountText(
  schedule: FeedingSchedule,
  day_number: number,
  units: DisplayUnits,
): string {
  const amount = volumeText(feedingAmountOn(schedule, day_number), units);
  return `${amount}, ${dailyAmountText(schedule, day_number, units)}`;
}

/**
 * How many feedings a day the baby had over the three days before today, to a tenth, given the day
 * of each feeding. Nothing when one of the three has no feeding, which is too little to go by.
 */
export function countedFeedingsPerDay(feeding_days: number[], today: number): number | undefined {
  const counts = COUNTED_DAYS.map(
    (days_ago) => feeding_days.filter((day) => day === today - days_ago).length,
  );
  if (counts.includes(0)) return undefined;
  const total = counts.reduce((sum, count) => sum + count, 0);
  return Math.round((total / COUNTED_DAYS.length) * 10) / 10;
}

/** Such as `8.7 feedings a day over the last 3 days`. */
export function countedFeedingsText(counted: number): string {
  return `${counted} ${counted === 1 ? 'feeding' : 'feedings'} a day over the last 3 days`;
}
