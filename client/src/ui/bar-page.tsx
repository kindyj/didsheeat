import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

interface BarPageProps {
  /** What stays at the bottom, under a thumb, whatever is scrolled. Nothing while there is none. */
  bar?: ReactNode;
  children: ReactNode;
}

/** One narrow column above a bar. On a low screen each of the two scrolls by itself. */
export function BarPage({ bar, children }: BarPageProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { backgroundColor: theme.ground }]}>
      <ScrollView
        style={styles.above}
        contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top + 8, 16) }]}
      >
        <View style={styles.column}>{children}</View>
      </ScrollView>
      {bar && (
        <ScrollView
          alwaysBounceVertical={false}
          style={[styles.bar, { backgroundColor: theme.raised }]}
          contentContainerStyle={[
            styles.barContent,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <View style={[styles.column, styles.barColumn]}>{bar}</View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  above: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  content: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 6 },
  column: { width: '100%', maxWidth: 440 },
  bar: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: '80%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  barContent: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 10 },
  barColumn: { gap: 8 },
});
