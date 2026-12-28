import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';

interface TextFieldProps extends TextInputProps {
  label: string;
  /** What rules out another reading of the label, in small words below it. */
  hint?: string;
  /** Stands at the end of the field, and is heard with the label. */
  unit?: string;
}

/** A field below its label, which is also its name to a screen reader. */
export function TextField({ label, hint, unit, ...input }: TextFieldProps) {
  const theme = useTheme();
  const theme_name = useChoice(useServices().theme_name);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      {hint && <Text style={[styles.hint, { color: theme.quiet }]}>{hint}</Text>}
      <View>
        <TextInput
          // Autofill is for signing in, whose fields ask for it.
          autoComplete="off"
          {...input}
          accessibilityLabel={unit ? `${label} in ${unit}` : label}
          keyboardAppearance={theme_name}
          placeholderTextColor={theme.quiet}
          style={[
            styles.input,
            unit !== undefined && styles.inputWithUnit,
            { color: theme.text, backgroundColor: theme.raised, borderColor: theme.line },
          ]}
        />
        {unit && (
          <View aria-hidden style={styles.unitPlace}>
            <Text style={[styles.unit, { color: theme.quiet }]}>{unit}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 17 },
  hint: { fontSize: 15, lineHeight: 21 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 20 },
  inputWithUnit: { paddingRight: 58 },
  unitPlace: {
    position: 'absolute',
    top: 0,
    right: 14,
    bottom: 0,
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  unit: { fontSize: 18 },
});
