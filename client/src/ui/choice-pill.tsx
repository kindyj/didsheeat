import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';

interface ChoicePillProps {
  role: 'radio' | 'checkbox';
  label: string;
  is_chosen: boolean;
  onPress: () => void;
}

/** One choice of a row, filled in when it is chosen. */
export function ChoicePill({ role, label, is_chosen, onPress }: ChoicePillProps) {
  const theme = useTheme();
  return (
    <Pressable
      role={role}
      aria-checked={is_chosen}
      onPress={onPress}
      style={[
        styles.choice,
        { borderColor: is_chosen ? theme.lamp : theme.line },
        { backgroundColor: is_chosen ? theme.lamp : 'transparent' },
      ]}
    >
      <Text style={[styles.words, { color: is_chosen ? theme.on_fill : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    flexGrow: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  words: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
});
