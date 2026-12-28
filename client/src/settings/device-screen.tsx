import { useChoice, useServices } from '@/services';
import { ChoiceRow, Page, QuietText, ThemeChoice } from '@/ui';
import { WeighInUnitsChoice } from '@/weigh-ins';

const VOLUME_UNITS = [
  { value: 'us', label: 'Ounces' },
  { value: 'metric', label: 'Millilitres' },
] as const;

/** What is chosen for this device alone, and kept on it. */
export function DeviceScreen() {
  const { display_units, weigh_in_units } = useServices();
  const has_weigh_in_choice = useChoice(weigh_in_units) !== '';
  return (
    <Page title="This device" back_link={{ href: '/settings', label: 'Settings' }}>
      <QuietText>Kept on this device. Nobody else sees a change.</QuietText>
      <ThemeChoice />
      <ChoiceRow
        label="Units for bottles and pumping"
        choices={VOLUME_UNITS}
        value={useChoice(display_units)}
        onChoose={(units) => void display_units.choose(units)}
      />
      <WeighInUnitsChoice />
      <QuietText>
        {!has_weigh_in_choice && 'Weigh-ins follow the choice above until you choose for them. '}
        The weigh-in page has the same choice. Changing it in one place changes it in both.
      </QuietText>
    </Page>
  );
}
