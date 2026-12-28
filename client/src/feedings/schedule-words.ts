import { feedingAmountOn, WEEKDAYS, type FeedingSchedule, type Weekday } from '@didsheeat/shared';

import { volumeText, type DisplayUnits } from '@/units';

export const WEEKDAY_NAMES: Record<Weekday, string> = {
  sunday: 'Sun',
  monday: 'Mon',
  tuesday: 'Tue',
  wednesday: 'Wed',
  thursday: 'Thu',
  friday: 'Fri',
  saturday: 'Sat',
};

export function feedingsText(feedings_per_day: number): string {
  return feedings_per_day === 1 ? '1 feeding' : `${feedings_per_day} feedings`;
}

/** What the schedule does from a day on, such as `Goes up 4 ml on Mon and Thu, to at most 150 ml`. */
export function describeSchedule(
  schedule: FeedingSchedule,
  day_number: number,
  units: DisplayUnits,
): string {
  const { step_volume_ml, step_weekdays, maximum_volume_ml, is_paused } = schedule;
  if (is_paused) return 'Paused';
  if (feedingAmountOn(schedule, day_number) === maximum_volume_ml) return 'At its maximum';
  const limit =
    maximum_volume_ml === null ? '' : `, to at most ${volumeText(maximum_volume_ml, units)}`;
  return `Goes up ${volumeText(step_volume_ml, units)} ${daysText(step_weekdays)}${limit}`;
}

function daysText(step_weekdays: Weekday[]): string {
  const days = weekdaysText(step_weekdays);
  return step_weekdays.length === WEEKDAYS.length ? days : `on ${days}`;
}

/** Such as `Mon and Thu`, or `every day`. */
export function weekdaysText(step_weekdays: Weekday[]): string {
  if (step_weekdays.length === WEEKDAYS.length) return 'every day';
  const names = WEEKDAYS.filter((weekday) => step_weekdays.includes(weekday)).map(
    (weekday) => WEEKDAY_NAMES[weekday],
  );
  const [last, ...others] = names.reverse();
  return others.length === 0 ? `${last}` : `${others.reverse().join(', ')} and ${last}`;
}
