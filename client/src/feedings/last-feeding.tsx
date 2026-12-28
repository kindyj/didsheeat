import type { Feeding } from '@didsheeat/shared';
import { StyleSheet, Text, View } from 'react-native';

import { clockText } from '@/days';
import { elapsedText } from '@/entries';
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
    return <Text style={[styles.none, color]}>No feeding in the last 7 days.</Text>;
  }
  const { occurred_at_ms } = feeding;
  const since_ms = now_ms - occurred_at_ms;
  const is_just_now = since_ms < 60_000;
  const at = `at ${clockText(occurred_at_ms, device.utcOffsetMinsAt)}`;
  return (
    <View style={styles.last}>
      <Text numberOfLines={1} style={[styles.who, { color: theme.quiet }]}>
        {`${baby_name} last ate`}
      </Text>
      <Text accessibilityRole="header" aria-level={1} style={[styles.answer, color]}>
        {is_just_now ? 'just now' : elapsedText(since_ms)}
      </Text>
      <Text style={[styles.what, color]}>
        {`${is_just_now ? '' : 'ago, '}${at}: ${describeFeeding(feeding, units)}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  last: { marginTop: 10 },
  none: { fontSize: 20, lineHeight: 28, marginTop: 10 },
  who: { fontSize: 18, lineHeight: 24 },
  answer: { fontSize: 56, lineHeight: 60, fontWeight: '700', letterSpacing: -2 },
  what: { fontSize: 17, lineHeight: 23 },
});
