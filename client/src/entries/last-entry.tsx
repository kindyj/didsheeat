import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

interface LastEntryProps {
  /** Such as `Last diaper`. */
  label: string;
  /** What it was and how long ago. */
  words: string;
  /** What today adds up to. */
  today: string;
}

/** What home says of a kind of entry other than the feedings, in less room than those take. */
export function LastEntry({ label, words, today }: LastEntryProps) {
  const theme = useTheme();
  return (
    <View>
      <Text style={[styles.small, { color: theme.quiet }]}>{label}</Text>
      <Text style={[styles.words, { color: theme.text }]}>{words}</Text>
      <Text style={[styles.small, { color: theme.quiet }]}>{today}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  small: { fontSize: 16, lineHeight: 23 },
});
