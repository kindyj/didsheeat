import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** One narrow column below a title, which scrolls clear of the keyboard. */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <View style={styles.column}>
        <Text accessibilityRole="header" aria-level={1} style={styles.title}>
          {title}
        </Text>
        {children}
      </View>
    </ScrollView>
  );
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <Text style={styles.paragraph}>{children}</Text>;
}

export function TextLink({ href, children }: { href: Href; children: string }) {
  return (
    <Link href={href} style={styles.link}>
      {children}
    </Link>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', paddingHorizontal: 20 },
  column: { width: '100%', maxWidth: 420, gap: 16 },
  title: { fontSize: 28, fontWeight: '600', color: '#1a1a1a' },
  paragraph: { fontSize: 16, lineHeight: 24, color: '#1a1a1a' },
  link: { fontSize: 16, color: '#0a5fb4', paddingVertical: 8 },
});
