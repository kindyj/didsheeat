import { ChoiceField } from './choice-field';
import { ChoicePill } from './choice-pill';

interface CheckRowProps<Value extends string> {
  label: string;
  choices: readonly { value: Value; label: string }[];
  values: readonly Value[];
  /** Given those chosen after a press, in the order of the choices. */
  onChange: (values: Value[]) => void;
}

/** Any number of a few, all in sight. */
export function CheckRow<Value extends string>({
  label,
  choices,
  values,
  onChange,
}: CheckRowProps<Value>) {
  const toggle = (pressed: Value) =>
    onChange(
      choices
        .map(({ value }) => value)
        .filter((value) => values.includes(value) !== (value === pressed)),
    );
  return (
    <ChoiceField role="group" label={label}>
      {choices.map((choice) => (
        <ChoicePill
          key={choice.value}
          role="checkbox"
          label={choice.label}
          is_chosen={values.includes(choice.value)}
          onPress={() => toggle(choice.value)}
        />
      ))}
    </ChoiceField>
  );
}
