import { useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, type ButtonTone } from './button';
import { FIELD_KINDS, type Field } from './fields';
import { Problem } from './problem';
import { TextField } from './text-field';
import { ShownError, useSend } from './use-send';

interface FormProps<Name extends string> {
  fields?: readonly Field<Name>[];
  /** What is chosen and not typed, below the fields. Its values are the caller's to keep. */
  children?: ReactNode;
  submit_label: string;
  tone?: ButtonTone;
  /** What it throws is shown, and what was typed stays. */
  onSubmit: (values: Record<Name, string>) => Promise<void>;
}

/** Fields and the button that sends them, or the button alone. */
export function Form<Name extends string = never>({
  fields = [],
  children,
  submit_label,
  tone,
  onSubmit,
}: FormProps<Name>) {
  const typed = useRef<Partial<Record<Name, string>>>({});
  const { is_sending, problem, send } = useSend();

  const submit = () =>
    send(async () => {
      const values: Partial<Record<Name, string>> = {};
      for (const { name, kind, first_text = '' } of fields) {
        const value = FIELD_KINDS[kind].read(typed.current[name] ?? first_text);
        if (value === undefined) throw new ShownError(FIELD_KINDS[kind].problem);
        values[name] = value;
      }
      await onSubmit(values as Record<Name, string>);
    });

  // The keyboard sends from the last field only when nothing is left to choose below it.
  const last_typed = children ? undefined : fields.length - 1;

  return (
    <View style={styles.form}>
      {fields.map(({ name, label, kind, first_text }, index) => (
        <TextField
          key={name}
          label={label}
          autoCapitalize="none"
          autoCorrect={false}
          {...FIELD_KINDS[kind].input}
          defaultValue={first_text}
          onChangeText={(text) => {
            typed.current[name] = text;
          }}
          onSubmitEditing={index === last_typed ? submit : undefined}
        />
      ))}
      {children}
      <Problem words={problem} />
      <Button label={submit_label} tone={tone} is_disabled={is_sending} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 14 } });
