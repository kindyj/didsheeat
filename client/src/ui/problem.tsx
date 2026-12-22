import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';

/** Always on the page, so that a screen reader hears the words arrive. */
export function Problem({ words }: { words: string | undefined }) {
  const theme = useTheme();
  return (
    <Text accessibilityLiveRegion="polite" style={[styles.problem, { color: theme.danger }]}>
      {words}
    </Text>
  );
}

const styles = StyleSheet.create({ problem: { fontSize: 17, lineHeight: 24 } });
