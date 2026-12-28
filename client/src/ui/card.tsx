import { Link, type Href } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

/** Rows that belong together, on ground of their own and with a line between them. */
export function Card({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.raised }]}>
      {Children.toArray(children).map((child, index) => (
        <View key={index} style={index > 0 && [styles.divided, { borderColor: theme.divider }]}>
          {child}
        </View>
      ))}
    </View>
  );
}

interface CardRowProps {
  label: string;
  /** In small words below the label. */
  detail?: string;
  /** In small words at the end of the row. */
  mark?: string;
}

/** A row that leads nowhere. */
export function CardRow(props: CardRowProps) {
  return (
    <View style={styles.row}>
      <RowWords {...props} />
    </View>
  );
}

export function CardLink({ href, ...words }: CardRowProps & { href: Href }) {
  return (
    <Link href={href} asChild>
      <Pressable style={styles.row}>
        <RowWords {...words} />
        <Chevron />
      </Pressable>
    </Link>
  );
}

/**
 * Leads somewhere after doing something first. It has no address of its own, because opened in
 * another tab that would leave out what comes first.
 */
export function CardPress({ onPress, ...words }: CardRowProps & { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={styles.row}>
      <RowWords {...words} />
      <Chevron />
    </Pressable>
  );
}

/** Says to the eye that a row leads somewhere. A screen reader hears that it is a link. */
export function Chevron() {
  return (
    <Text aria-hidden style={[styles.chevron, { color: useTheme().quiet }]}>
      ›
    </Text>
  );
}

function RowWords({ label, detail, mark }: CardRowProps) {
  const theme = useTheme();
  return (
    <>
      <View style={styles.words}>
        <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
        {detail && <Text style={[styles.detail, { color: theme.quiet }]}>{detail}</Text>}
      </View>
      {mark && <Text style={[styles.mark, { color: theme.quiet }]}>{mark}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, paddingHorizontal: 14 },
  divided: { borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingVertical: 8 },
  words: { flex: 1 },
  label: { fontSize: 18, lineHeight: 24 },
  detail: { fontSize: 15, lineHeight: 21 },
  mark: { fontSize: 16, lineHeight: 21 },
  chevron: { fontSize: 24, lineHeight: 32 },
});
