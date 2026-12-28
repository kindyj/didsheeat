import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import type { PressedPart, SchedulePart, Sentence } from './sentence-words';

interface ScheduleSentenceProps {
  sentence: Sentence;
  /** Whether its parts cannot be changed now. */
  is_disabled: boolean;
  onPress: (part: SchedulePart) => void;
}

/**
 * A sentence whose parts are pressed to change them. Each word is laid out by itself, because a
 * button inside a `Text` does not stand on the line on an iPhone. A screen reader is spared the
 * single words: it hears each button with the words around it, which together say the sentence.
 */
export function ScheduleSentence({ sentence, is_disabled, onPress }: ScheduleSentenceProps) {
  return (
    <View style={styles.sentence}>
      {sentence.flatMap((piece, place) =>
        typeof piece === 'string'
          ? piece.split(/\s+/).map((word, index) => <Word key={`${place} ${index}`} word={word} />)
          : [
              <PartButton
                key={piece.part}
                pressed={piece}
                is_disabled={is_disabled}
                onPress={() => onPress(piece.part)}
              />,
            ],
      )}
    </View>
  );
}

function Word({ word }: { word: string }) {
  const theme = useTheme();
  return (
    <View aria-hidden style={styles.word}>
      <Text style={[styles.words, { color: theme.text }]}>{word}</Text>
    </View>
  );
}

interface PartButtonProps {
  pressed: PressedPart;
  is_disabled: boolean;
  onPress: () => void;
}

function PartButton({ pressed, is_disabled, onPress }: PartButtonProps) {
  const theme = useTheme();
  const { words, heard, is_missing = false, mark } = pressed;
  const colors = is_missing
    ? { borderColor: theme.link }
    : { borderColor: theme.line, backgroundColor: theme.raised };
  return (
    <View style={styles.part}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={heard}
        disabled={is_disabled}
        onPress={onPress}
        style={({ pressed: is_pressed }) => [
          styles.button,
          is_missing && styles.missing,
          colors,
          (is_disabled || is_pressed) && styles.dimmed,
        ]}
      >
        <Text style={[styles.words, styles.pressed, { color: theme.link }]}>{words}</Text>
      </Pressable>
      {mark && <Word word={mark} />}
    </View>
  );
}

const styles = StyleSheet.create({
  sentence: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 6,
    rowGap: 8,
  },
  word: { maxWidth: '100%' },
  words: { fontSize: 21, lineHeight: 28 },
  part: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%' },
  button: {
    flexShrink: 1,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  missing: { borderStyle: 'dashed' },
  pressed: { fontWeight: '600' },
  dimmed: { opacity: 0.55 },
});
