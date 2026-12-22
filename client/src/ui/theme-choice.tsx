import { useChoice, useServices } from '@/services';
import { ChoiceRow } from './choice-row';

/** Dark unless the caregiver says otherwise, whatever the device is set to. */
export function ThemeChoice() {
  const { theme_name } = useServices();
  return (
    <ChoiceRow
      label="Appearance"
      choices={[
        { value: 'dark', label: 'Dark' },
        { value: 'light', label: 'Light' },
      ]}
      value={useChoice(theme_name)}
      onChoose={(name) => void theme_name.choose(name)}
    />
  );
}
