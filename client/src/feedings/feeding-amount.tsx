import { feedingAmountOn, type FeedingSchedule } from '@didsheeat/shared';
import { StyleSheet, Text, View } from 'react-native';

import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';
import { volumeText } from '@/units';
import { describeSchedule } from './schedule-words';

interface FeedingAmountProps {
  schedule: FeedingSchedule;
  /** The caregiver's day. */
  day_number: number;
}

/** What the baby's feeding schedule has come to on a day. */
export function FeedingAmount({ schedule, day_number }: FeedingAmountProps) {
  const units = useChoice(useServices().display_units);
  const theme = useTheme();
  return (
    <View>
      <Text style={[styles.small, { color: theme.quiet }]}>Feeding amount</Text>
      <Text style={[styles.amount, { color: theme.text }]}>
        {volumeText(feedingAmountOn(schedule, day_number), units)}
      </Text>
      <Text style={[styles.small, { color: theme.quiet }]}>
        {describeSchedule(schedule, day_number, units)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  small: { fontSize: 16, lineHeight: 23 },
});
