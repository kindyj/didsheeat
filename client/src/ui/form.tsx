import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError } from '@/api';
import { FIELD_KINDS, type Field } from './fields';

interface FormProps<Name extends string> {
  fields?: readonly Field<Name>[];
  submit_label: string;
  is_destructive?: boolean;
  /** What it throws is shown, and what was typed stays. */
  onSubmit: (values: Record<Name, string>) => Promise<void>;
}

/** Fields and the button that sends them, or the button alone. */
export function Form<Name extends string = never>({
  fields = [],
  submit_label,
  is_destructive = false,
  onSubmit,
}: FormProps<Name>) {
  const typed = useRef<Partial<Record<Name, string>>>({});
  const [is_sending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function submit() {
    if (is_sending) return;
    const values: Partial<Record<Name, string>> = {};
    for (const { name, kind } of fields) {
      const value = FIELD_KINDS[kind].read(typed.current[name] ?? '');
      if (value === undefined) {
        setProblem(FIELD_KINDS[kind].problem);
        return;
      }
      values[name] = value;
    }

    setProblem(undefined);
    setIsSending(true);
    try {
      await onSubmit(values as Record<Name, string>);
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    } finally {
      setIsSending(false);
    }
  }

  return (
    <View style={styles.form}>
      {fields.map(({ name, label, kind }, index) => (
        <View key={name} style={styles.field}>
          <Text style={styles.label}>{label}</Text>
          <TextInput
            {...FIELD_KINDS[kind].input}
            accessibilityLabel={label}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(text) => {
              typed.current[name] = text;
            }}
            onSubmitEditing={index === fields.length - 1 ? submit : undefined}
            style={styles.input}
          />
        </View>
      ))}
      <Text accessibilityLiveRegion="polite" style={styles.problem}>
        {problem}
      </Text>
      <Pressable
        accessibilityRole="button"
        disabled={is_sending}
        onPress={submit}
        style={[styles.button, is_destructive && styles.destructive, is_sending && styles.sending]}
      >
        <Text style={styles.buttonLabel}>{submit_label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  field: { gap: 4 },
  label: { fontSize: 16, color: '#1a1a1a' },
  input: { borderWidth: 1, borderColor: '#767676', borderRadius: 8, padding: 12, fontSize: 16 },
  problem: { fontSize: 16, color: '#b3261e' },
  button: { alignItems: 'center', backgroundColor: '#0a5fb4', borderRadius: 8, padding: 14 },
  destructive: { backgroundColor: '#b3261e' },
  sending: { opacity: 0.5 },
  buttonLabel: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
});
