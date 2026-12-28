import { feedingAmountOn, type Feeding, type FeedingSchedule } from '@didsheeat/shared';

import { dayOf } from '@/days';
import { useChoice, useServices } from '@/services';
import { SheetLink } from '@/ui';
import { volumeText } from '@/units';
import { countedFeedingsPerDay, countedFeedingsText, dailyAmountText } from './next-bottle';
import { describeSchedule } from './schedule-words';

interface ScheduleLinkProps {
  /** The baby's own, if it has one and it could be read. */
  schedule: FeedingSchedule | undefined;
  /** The baby's feedings of the last days. */
  feedings: Feeding[];
  now_ms: number;
  onPress: () => void;
}

/** The way to the feeding schedule, with what it has come to today. */
export function ScheduleLink({ schedule, feedings, now_ms, onPress }: ScheduleLinkProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);

  function describeToday(known: FeedingSchedule): string[] {
    const dayOfInstant = (at_ms: number) => dayOf(at_ms, device.utcOffsetMinsAt);
    const today = dayOfInstant(now_ms);
    const feeding_days = feedings.map(({ occurred_at_ms }) => dayOfInstant(occurred_at_ms));
    const counted = countedFeedingsPerDay(feeding_days, today);
    const amount = volumeText(feedingAmountOn(known, today), units);
    return [
      `Feeding amount ${amount}, ${dailyAmountText(known, today, units)}`,
      describeSchedule(known, today, units),
      ...(counted === undefined ? [] : [countedFeedingsText(counted)]),
    ];
  }

  return (
    <SheetLink
      href="/feeding-schedule"
      label="Feeding schedule"
      details={schedule && describeToday(schedule)}
      onPress={onPress}
    />
  );
}
