import type { Feeding } from '@didsheeat/shared';
import { StyleSheet, Text, View } from 'react-native';

import { clockText } from '@/days';
import { agoText } from '@/entries';
import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';
import { describeFeeding } from './feeding-words';

interface LastFeedingProps {
  baby_name: string;
  feeding: Feeding | undefined;
  now_ms: number;
}

/** The answer to the app's name, to be read from across a dark room. */
export function LastFeeding({ baby_name, feeding, now_ms }: LastFeedingProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const theme = useTheme();
  const color = { color: theme.text };

  if (!feeding) {
    return <Text style={[styles.detail, color]}>No feeding in the last 7 days.</Text>;
  }
  return (
    <View>
      <Text style={[styles.detail, { color: theme.quiet }]}>
        {`${baby_name} last ate at ${clockText(feeding.occurred_at_ms, device.utcOffsetMinsAt)}`}
      </Text>
      <Text accessibilityRole="header" aria-level={1} style={[styles.answer, color]}>
        {agoText(feeding.occurred_at_ms, now_ms)}
      </Text>
      <Text style={[styles.detail, color]}>{describeFeeding(feeding, units)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  answer: { fontSize: 52, lineHeight: 58, fontWeight: '700', letterSpacing: -1, marginVertical: 4 },
  detail: { fontSize: 20, lineHeight: 28 },
});
