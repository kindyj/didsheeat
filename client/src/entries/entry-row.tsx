import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

interface EntryRowProps {
  /** The time of day, or the day in a list that covers many. */
  when: string;
  words: string;
  note: string | null;
  onPress: () => void;
}

/** One entry in a list, which opens its form. */
export function EntryRow({ when, words, note, onPress }: EntryRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, { borderColor: theme.line }]}
    >
      <Text style={[styles.when, { color: theme.text }]}>{when}</Text>
      <View style={styles.words}>
        <Text style={[styles.what, { color: theme.text }]}>{words}</Text>
        {note && <Text style={[styles.note, { color: theme.quiet }]}>{note}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16, minHeight: 64, paddingVertical: 14, borderTopWidth: 1 },
  when: { minWidth: 84, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  words: { flex: 1, gap: 2 },
  what: { fontSize: 18, lineHeight: 24 },
  note: { fontSize: 16, lineHeight: 22 },
});
