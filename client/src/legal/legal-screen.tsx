import { Link } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, Text, useColorScheme, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EFFECTIVE_DATE, type LegalDocument, type LegalSection } from './document.ts';
import { LinkedText } from './linked-text';
import { PRIVACY_POLICY } from './privacy-text.ts';
import { TERMS_OF_USE } from './terms-text.ts';

const PALETTES = {
  light: { background: '#ffffff', text: '#1a1a1a', link: '#0a5fb4' },
  dark: { background: '#111214', text: '#e8e8ea', link: '#7ab8ff' },
};

type Palette = (typeof PALETTES)['light'];

export function PrivacyScreen() {
  return <LegalScreen document={PRIVACY_POLICY} />;
}

export function TermsScreen() {
  return <LegalScreen document={TERMS_OF_USE} />;
}

function LegalScreen({ document }: { document: LegalDocument }) {
  const is_dark = useColorScheme() === 'dark';
  const palette = PALETTES[is_dark ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const text = [styles.body, { color: palette.text }];

  return (
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <StatusBar style={is_dark ? 'light' : 'dark'} />
      <View style={styles.column}>
        <Link href="/" dismissTo style={[styles.link, { color: palette.link }]}>
          Did She Eat home
        </Link>
        <Text
          accessibilityRole="header"
          aria-level={1}
          style={[styles.title, { color: palette.text }]}
        >
          {document.title}
        </Text>
        <Text style={text}>In effect from {EFFECTIVE_DATE}</Text>
        {document.intro.map((paragraph) => (
          <LinkedText
            key={paragraph}
            words={paragraph}
            style={text}
            link_style={{ color: palette.link }}
          />
        ))}
        {document.sections.map((section) => (
          <Section key={section.heading} section={section} palette={palette} />
        ))}
      </View>
    </ScrollView>
  );
}

function Section({ section, palette }: { section: LegalSection; palette: Palette }) {
  const color = { color: palette.text };
  const linked = (words: string, key: string, extra?: TextStyle) => (
    <LinkedText
      key={key}
      words={words}
      style={[styles.body, color, extra]}
      link_style={{ color: palette.link }}
    />
  );

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" aria-level={2} style={[styles.heading, color]}>
        {section.heading}
      </Text>
      {section.paragraphs.map((words) => linked(words, words))}
      {section.bullets?.map((bullet) => (
        <View key={bullet} style={styles.bullet}>
          <Text style={[styles.body, color]}>•</Text>
          {linked(bullet, bullet, styles.bulletText)}
        </View>
      ))}
      {section.closing?.map((words) => linked(words, words))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', paddingHorizontal: 20 },
  column: { width: '100%', maxWidth: 680, gap: 14 },
  title: { fontSize: 28, fontWeight: '600' },
  heading: { fontSize: 19, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24 },
  link: { fontSize: 16, paddingVertical: 8 },
  section: { gap: 8, marginTop: 8 },
  bullet: { flexDirection: 'row', gap: 8 },
  bulletText: { flex: 1 },
});
