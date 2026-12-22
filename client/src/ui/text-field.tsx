import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';

interface TextFieldProps extends TextInputProps {
  label: string;
}

/** A field below its label, which is also its name to a screen reader. */
export function TextField({ label, ...input }: TextFieldProps) {
  const theme = useTheme();
  const theme_name = useChoice(useServices().theme_name);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <TextInput
        // Autofill is for signing in, whose fields ask for it.
        autoComplete="off"
        {...input}
        accessibilityLabel={label}
        keyboardAppearance={theme_name}
        placeholderTextColor={theme.quiet}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.raised, borderColor: theme.line },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 17 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 20 },
});
