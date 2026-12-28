import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

/** The way to the privacy policy and the terms, for the foot of a screen. */
export function LegalLinks() {
  const link = [styles.link, { color: useTheme().link }];
  return (
    <View style={styles.row}>
      <Link href="/privacy" style={link}>
        Privacy policy
      </Link>
      <Link href="/terms" style={link}>
        Terms of use
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
  link: { fontSize: 16, paddingVertical: 12 },
});
