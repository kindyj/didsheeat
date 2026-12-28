import { ChoiceField } from './choice-field';
import { ChoicePill } from './choice-pill';

export interface ChoiceRowProps<Value extends string> {
  label: string;
  choices: readonly { value: Value; label: string }[];
  /** The one chosen, if any is yet. */
  value: Value | undefined;
  onChoose: (value: Value) => void;
}

/** One of a few, all in sight. */
export function ChoiceRow<Value extends string>({
  label,
  choices,
  value,
  onChoose,
}: ChoiceRowProps<Value>) {
  return (
    <ChoiceField role="radiogroup" label={label}>
      {choices.map((choice) => (
        <ChoicePill
          key={choice.value}
          role="radio"
          label={choice.label}
          is_chosen={choice.value === value}
          onPress={() => onChoose(choice.value)}
        />
      ))}
    </ChoiceField>
  );
}
