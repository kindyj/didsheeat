import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Palette } from '@/theme';

/**
 * What a button is filled with, or `plain` for an outline and `link` for the words alone.
 * `danger_plain` is an outline too, for what asks before it does something that `danger` then does.
 */
export type ButtonTone = 'lamp' | 'dusk' | 'danger' | 'danger_plain' | 'plain' | 'link';

/** A label longer than this is set smaller on a big button, so that a third of a phone holds it. */
const LONGEST_BIG_LABEL = 8;

interface ButtonProps {
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  /** `big` is for the few that are pressed half-asleep. */
  size?: 'normal' | 'medium' | 'big';
  is_disabled?: boolean;
}

export function Button({
  label,
  onPress,
  tone = 'lamp',
  size = 'normal',
  is_disabled = false,
}: ButtonProps) {
  const theme = useTheme();
  const { words_color, ...colors } = colorsOf(tone, theme);
  const has_big_label = size === 'big' && label.length <= LONGEST_BIG_LABEL;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={is_disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        size !== 'normal' && styles[size],
        colors,
        (is_disabled || pressed) && styles.dimmed,
      ]}
    >
      <Text style={[styles.label, has_big_label && styles.bigLabel, { color: words_color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function colorsOf(tone: ButtonTone, theme: Palette) {
  if (tone === 'plain') return { borderColor: theme.line, words_color: theme.text };
  if (tone === 'danger_plain') return { borderColor: theme.danger, words_color: theme.danger };
  if (tone === 'link') return { borderColor: 'transparent', words_color: theme.link };
  return { backgroundColor: theme[tone], borderColor: theme[tone], words_color: theme.on_fill };
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  medium: { minHeight: 56, paddingHorizontal: 8 },
  big: { minHeight: 76, borderRadius: 20, paddingHorizontal: 8 },
  dimmed: { opacity: 0.55 },
  label: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
  bigLabel: { fontSize: 22 },
});
