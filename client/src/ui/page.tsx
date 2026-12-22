import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

interface PageProps {
  title: string;
  /** Puts the way home above the title. */
  has_home_link?: boolean;
  children: ReactNode;
}

/** One narrow column below a title, which scrolls clear of the keyboard. */
export function Page({ title, has_home_link = false, children }: PageProps) {
  const theme = useTheme();
  return (
    <Column>
      {has_home_link && (
        <Link href="/" dismissTo style={[styles.link, { color: theme.link }]}>
          Home
        </Link>
      )}
      <Text accessibilityRole="header" aria-level={1} style={[styles.title, { color: theme.text }]}>
        {title}
      </Text>
      {children}
    </Column>
  );
}

/** The column alone, at least as tall as the screen, for a page that arranges itself. */
export function Column({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.ground }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.column}>{children}</View>
    </ScrollView>
  );
}

export function Heading({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text accessibilityRole="header" aria-level={2} style={[styles.heading, { color: theme.text }]}>
      {children}
    </Text>
  );
}

export function Paragraph({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={[styles.paragraph, { color: theme.text }]}>{children}</Text>;
}

export function TextLink({ href, children }: { href: Href; children: string }) {
  const theme = useTheme();
  return (
    <Link href={href} style={[styles.link, { color: theme.link }]}>
      {children}
    </Link>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 20 },
  column: { flexGrow: 1, width: '100%', maxWidth: 440, gap: 16 },
  title: { fontSize: 30, fontWeight: '700' },
  heading: { fontSize: 21, fontWeight: '600', marginTop: 16 },
  paragraph: { fontSize: 17, lineHeight: 25 },
  link: { fontSize: 17, paddingVertical: 12 },
});
