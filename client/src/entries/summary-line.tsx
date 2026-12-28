import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

interface SummaryLineProps {
  /** Such as `Today`. Without one the line goes on from the one above. */
  label?: string;
  words: string;
}

/** What home says in the least room of what need not be seen from afar. */
export function SummaryLine({ label, words }: SummaryLineProps) {
  const theme = useTheme();
  const quiet = { color: theme.quiet };
  return (
    <View style={styles.line}>
      <View style={styles.label}>
        {label && <Text style={[styles.words, quiet]}>{label}</Text>}
      </View>
      <Text style={[styles.words, styles.rest, quiet]}>{words}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row' },
  label: { width: 72 },
  rest: { flex: 1 },
  words: { fontSize: 15, lineHeight: 20 },
});
