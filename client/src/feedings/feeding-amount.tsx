import { feedingAmountOn, type Feeding, type FeedingSchedule } from '@didsheeat/shared';
import { StyleSheet, Text, View } from 'react-native';

import { dayOf } from '@/days';
import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';
import { volumeText } from '@/units';
import {
  countedFeedingsPerDay,
  countedFeedingsText,
  dailyAmountText,
  nextBottleAt,
} from './next-bottle';
import { describeSchedule } from './schedule-words';

interface FeedingAmountProps {
  schedule: FeedingSchedule;
  /** The baby's feedings of the last days, the earliest first. */
  feedings: Feeding[];
  now_ms: number;
}

/** The next bottle, and what the baby's feeding schedule has come to today. */
export function FeedingAmount({ schedule, feedings, now_ms }: FeedingAmountProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const theme = useTheme();
  const quiet = [styles.small, { color: theme.quiet }];

  const dayOfInstant = (at_ms: number) => dayOf(at_ms, device.utcOffsetMinsAt);
  const today = dayOfInstant(now_ms);
  const feeding_days = feedings.map(({ occurred_at_ms }) => dayOfInstant(occurred_at_ms));
  const counted = countedFeedingsPerDay(feeding_days, today);
  return (
    <View>
      <Text style={quiet}>Next bottle</Text>
      <Text style={[styles.next, { color: theme.text }]}>
        {volumeText(nextBottleAt(schedule, feedings, now_ms, today), units)}
      </Text>
      <Text style={quiet}>Feeding amount</Text>
      <Text style={[styles.amount, { color: theme.text }]}>
        {volumeText(feedingAmountOn(schedule, today), units)}
      </Text>
      <Text style={quiet}>{describeSchedule(schedule, today, units)}</Text>
      <Text style={quiet}>{dailyAmountText(schedule, today, units)}</Text>
      {counted !== undefined && <Text style={quiet}>{countedFeedingsText(counted)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  next: { fontSize: 28, lineHeight: 36, fontWeight: '700' },
  amount: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  small: { fontSize: 16, lineHeight: 23 },
});
