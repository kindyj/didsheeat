import { feedingAmountOn, type Feeding, type FeedingSchedule } from '@didsheeat/shared';

import { dayOf } from '@/days';
import { elapsedText } from '@/entries';
import { useChoice, useServices } from '@/services';
import { volumeText } from '@/units';
import { AmountPair } from './amount-pair';
import { nextBottleAt } from './next-bottle';
import { dueText, isDue, nextFeedingAfter } from './next-feeding';

interface FeedingAmountsProps {
  schedule: FeedingSchedule;
  /** The baby's feedings of the last days, the earliest first. */
  feedings: Feeding[];
  now_ms: number;
}

/**
 * How much at the next feeding and how much if fed now, each always in its own place. The next
 * feeding is the large one until it is due, and then the amount for now is.
 */
export function FeedingAmounts({ schedule, feedings, now_ms }: FeedingAmountsProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const offsetAt = device.utcOffsetMinsAt;
  const today = dayOf(now_ms, offsetAt);
  const now_volume = volumeText(nextBottleAt(schedule, feedings, now_ms, today), units);
  const last_fed_at_ms = feedings.at(-1)?.occurred_at_ms;

  if (last_fed_at_ms === undefined) {
    const amount = volumeText(feedingAmountOn(schedule, today), units);
    return (
      <AmountPair
        amounts={[
          { label: 'Next feeding', amount, detail: 'no time yet', is_large: false },
          {
            label: 'If fed now',
            amount: now_volume,
            detail: 'the feeding amount',
            is_large: true,
          },
        ]}
      />
    );
  }
  const { due_at_ms, volume_ml } = nextFeedingAfter(schedule, last_fed_at_ms, offsetAt);
  const is_due = isDue(due_at_ms, now_ms);
  const since_ms = now_ms - last_fed_at_ms;
  return (
    <AmountPair
      amounts={[
        {
          label: 'Next feeding',
          amount: volumeText(volume_ml, units),
          detail: dueText(due_at_ms, now_ms, offsetAt),
          is_large: !is_due,
        },
        {
          label: 'If fed now',
          amount: now_volume,
          detail: since_ms < 60_000 ? 'just fed' : `after ${elapsedText(since_ms)}`,
          is_large: is_due,
        },
      ]}
    />
  );
}
