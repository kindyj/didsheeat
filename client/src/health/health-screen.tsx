import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SignOutButton } from '@/auth';
import { LegalLinks } from '@/legal';
import { useServices } from '@/services';

const MESSAGES = {
  checking: 'Checking the server…',
  ok: 'The server is working.',
  unreachable: 'The server cannot be reached.',
};

export function HealthScreen() {
  const { api } = useServices();
  const [status, setStatus] = useState<keyof typeof MESSAGES>('checking');

  useEffect(() => {
    let is_mounted = true;
    api.getHealth().then(
      () => is_mounted && setStatus('ok'),
      () => is_mounted && setStatus('unreachable'),
    );
    return () => {
      is_mounted = false;
    };
  }, [api]);

  return (
    <View style={styles.screen}>
      <View style={styles.status}>
        <Text accessibilityRole="header" style={styles.title}>
          Did She Eat
        </Text>
        <Text accessibilityLiveRegion="polite">{MESSAGES[status]}</Text>
        <SignOutButton />
      </View>
      <LegalLinks />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24 },
  status: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { fontSize: 28, fontWeight: '600' },
});
