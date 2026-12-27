import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

interface ChoiceFieldProps {
  role: 'radiogroup' | 'group';
  label: string;
  children: ReactNode;
}

/** Choices below their label, all in sight. They wrap onto a second line when they do not fit. */
export function ChoiceField({ role, label, children }: ChoiceFieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View role={role} aria-label={label} style={styles.row}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 17 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
