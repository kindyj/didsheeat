import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

interface PageProps {
  title: string;
  /** Puts the way home above the title. */
  has_home_link?: boolean;
  /** Puts the way back to the screen this one belongs to above the title. */
  back_link?: { href: Href; label: string };
  /** Sets the title smaller, for one that is an email address. */
  has_small_title?: boolean;
  children: ReactNode;
}

/** One narrow column below a title, which scrolls clear of the keyboard. */
export function Page({ children, ...top }: PageProps) {
  return (
    <Column>
      <PageTop {...top} />
      {children}
    </Column>
  );
}

/** The way back and the title alone, for a page that arranges itself. */
export function PageTop({
  title,
  has_home_link = false,
  back_link = has_home_link ? { href: '/', label: 'Home' } : undefined,
  has_small_title = false,
}: Omit<PageProps, 'children'>) {
  const theme = useTheme();
  return (
    <>
      {back_link && (
        <Link href={back_link.href} dismissTo style={[styles.link, { color: theme.link }]}>
          {back_link.label}
        </Link>
      )}
      <Text
        accessibilityRole="header"
        aria-level={1}
        style={[styles.title, has_small_title && styles.smallTitle, { color: theme.text }]}
      >
        {title}
      </Text>
    </>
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

/** Words that explain what is beside them. */
export function QuietText({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={[styles.quiet, { color: theme.quiet }]}>{children}</Text>;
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
  smallTitle: { fontSize: 26 },
  heading: { fontSize: 21, fontWeight: '600', marginTop: 16 },
  paragraph: { fontSize: 17, lineHeight: 25 },
  quiet: { fontSize: 15, lineHeight: 21 },
  link: { fontSize: 17, paddingVertical: 12 },
});
