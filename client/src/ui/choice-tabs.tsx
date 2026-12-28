import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import type { ChoiceRowProps } from './choice-row';

/** One of a few, as `ChoiceRow`, in less room: the label is only heard. */
export function ChoiceTabs<Value extends string>(props: ChoiceRowProps<Value>) {
  const { label, choices, value, onChoose } = props;
  const theme = useTheme();
  return (
    <View role="radiogroup" aria-label={label} style={styles.row}>
      {choices.map((choice) => {
        const is_chosen = choice.value === value;
        return (
          <Pressable
            key={choice.value}
            role="radio"
            aria-checked={is_chosen}
            onPress={() => onChoose(choice.value)}
            style={[styles.tab, is_chosen && { backgroundColor: theme.raised }]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.words,
                is_chosen && styles.chosen,
                { color: is_chosen ? theme.text : theme.quiet },
              ]}
            >
              {choice.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tab: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 84,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 8,
  },
  words: { fontSize: 17 },
  chosen: { fontWeight: '600' },
});
