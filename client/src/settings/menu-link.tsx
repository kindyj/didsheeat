import { Link, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme';
import { Chevron } from '@/ui';

/** Below this height, in points, the lines stand closer so that the four still fit. */
const LOW_SCREEN = 700;

interface MenuLinkProps {
  href: Href;
  label: string;
  /** What is set now, if it is known. */
  now: string | undefined;
  /** Whom a change there is seen by. */
  affects: string;
}

/** One of the four lines of the settings menu. */
export function MenuLink({ href, label, now, affects }: MenuLinkProps) {
  const theme = useTheme();
  const is_low = useWindowDimensions().height < LOW_SCREEN;
  // One object: the router cannot make a link of a child whose style is an array.
  const line = StyleSheet.flatten([
    styles.line,
    is_low && styles.low,
    { borderColor: theme.divider },
  ]);
  return (
    <Link href={href} asChild>
      <Pressable style={line}>
        <View style={styles.words}>
          <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
          {now && <Text style={[styles.now, { color: theme.text }]}>{now}</Text>}
          <Text style={[styles.affects, { color: theme.quiet }]}>{affects}</Text>
        </View>
        <Chevron />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 116,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  low: { minHeight: 92, paddingVertical: 6 },
  words: { flex: 1, gap: 3 },
  label: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  now: { fontSize: 17, lineHeight: 23 },
  affects: { fontSize: 15, lineHeight: 21 },
});
