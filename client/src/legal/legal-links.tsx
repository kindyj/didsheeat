import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

/** The way to the privacy policy and the terms, for the foot of a screen. */
export function LegalLinks() {
  return (
    <View style={styles.row}>
      <Link href="/privacy" style={styles.link}>
        Privacy policy
      </Link>
      <Link href="/terms" style={styles.link}>
        Terms of use
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  link: { color: '#0a5fb4', fontSize: 16, paddingVertical: 8 },
});
