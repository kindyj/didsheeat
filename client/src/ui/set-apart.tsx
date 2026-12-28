import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

/** Keeps what it holds, such as what cannot be undone, away from what is above it. */
export function SetApart({ children }: { children: ReactNode }) {
  return <View style={[styles.apart, { borderColor: useTheme().divider }]}>{children}</View>;
}

const styles = StyleSheet.create({
  apart: { gap: 12, marginTop: 24, paddingTop: 24, borderTopWidth: 1 },
});
