import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

interface ChoiceRowProps<Value extends string> {
  label: string;
  choices: readonly { value: Value; label: string }[];
  /** The one chosen, if any is yet. */
  value: Value | undefined;
  onChoose: (value: Value) => void;
}

/** One of a few, all in sight. They wrap onto a second line when they do not fit. */
export function ChoiceRow<Value extends string>({
  label,
  choices,
  value,
  onChoose,
}: ChoiceRowProps<Value>) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View role="radiogroup" aria-label={label} style={styles.row}>
        {choices.map((choice) => {
          const is_chosen = choice.value === value;
          return (
            <Pressable
              key={choice.value}
              role="radio"
              aria-checked={is_chosen}
              onPress={() => onChoose(choice.value)}
              style={[
                styles.choice,
                { borderColor: is_chosen ? theme.lamp : theme.line },
                { backgroundColor: is_chosen ? theme.lamp : 'transparent' },
              ]}
            >
              <Text style={[styles.words, { color: is_chosen ? theme.on_fill : theme.text }]}>
                {choice.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 17 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
