import { feedingAmountOn, type Feeding, type FeedingSchedule } from '@didsheeat/shared';
import { StyleSheet, Text, View } from 'react-native';

import { dayOf } from '@/days';
import { elapsedText } from '@/entries';
import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';
import { volumeText } from '@/units';
import { nextBottleAt } from './next-bottle';
import { dueText, isDue, nextFeedingAfter } from './next-feeding';

/** A longer amount, such as `10.14 oz`, is set smaller so that half a phone holds it. */
const LONGEST_LARGE_AMOUNT = 6;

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
      <View style={styles.row}>
        <Amount label="Next feeding" amount={amount} detail="no time yet" is_large={false} />
        <Amount label="If fed now" amount={now_volume} detail="the feeding amount" is_large />
      </View>
    );
  }
  const { due_at_ms, volume_ml } = nextFeedingAfter(schedule, last_fed_at_ms, offsetAt);
  const is_due = isDue(due_at_ms, now_ms);
  const since_ms = now_ms - last_fed_at_ms;
  return (
    <View style={styles.row}>
      <Amount
        label="Next feeding"
        amount={volumeText(volume_ml, units)}
        detail={dueText(due_at_ms, now_ms, offsetAt)}
        is_large={!is_due}
      />
      <Amount
        label="If fed now"
        amount={now_volume}
        detail={since_ms < 60_000 ? 'just fed' : `after ${elapsedText(since_ms)}`}
        is_large={is_due}
      />
    </View>
  );
}

interface AmountProps {
  label: string;
  amount: string;
  detail: string;
  is_large: boolean;
}

function Amount({ label, amount, detail, is_large }: AmountProps) {
  const theme = useTheme();
  const words_color = { color: is_large ? theme.text : theme.quiet };
  const box_colors = is_large
    ? { backgroundColor: theme.raised, borderColor: theme.raised }
    : { borderColor: theme.divider };
  return (
    <View style={[styles.box, box_colors]}>
      <Text style={[styles.label, is_large && styles.strong, words_color]}>{label}</Text>
      <Text
        numberOfLines={1}
        style={[
          styles.amount,
          is_large && styles.large,
          is_large && amount.length > LONGEST_LARGE_AMOUNT && styles.long,
          { color: theme.text },
        ]}
      >
        {amount}
      </Text>
      <Text style={[styles.detail, words_color]}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 10 },
  box: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 7,
    paddingHorizontal: 13,
  },
  label: { fontSize: 16, lineHeight: 21 },
  strong: { fontWeight: '600' },
  amount: { fontSize: 28, lineHeight: 46, letterSpacing: -1 },
  large: { fontSize: 42, fontWeight: '700' },
  long: { fontSize: 32 },
  detail: { fontSize: 15, lineHeight: 20 },
});
