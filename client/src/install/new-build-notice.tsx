import { useEffect, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button } from '@/ui';

/**
 * Offers the newer build when there is one. The caregiver says when, because loading the page again
 * loses what is typed in a form.
 */
export function NewBuildNotice() {
  const { new_build } = useServices();
  const theme = useTheme();
  const is_ready = useSyncExternalStore(new_build.subscribe, new_build.isReady, new_build.isReady);

  useEffect(() => {
    new_build.watch();
    const listening = AppState.addEventListener('change', (state) => {
      if (state === 'active') void new_build.check();
    });
    return () => listening.remove();
  }, [new_build]);

  if (!is_ready) return null;
  return (
    <View style={[styles.notice, { backgroundColor: theme.raised, borderColor: theme.line }]}>
      <Text accessibilityRole="alert" style={[styles.words, { color: theme.text }]}>
        A new version is ready.
      </Text>
      <Button label="Update" tone="plain" onPress={new_build.open} />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  words: { flexShrink: 1, fontSize: 18, lineHeight: 26 },
});
