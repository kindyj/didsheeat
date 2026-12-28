import { useChoice, useServices } from '@/services';
import { ChoiceRow } from '@/ui';
import type { DisplayUnits } from '@/units';

const UNITS = [
  { value: 'us', label: 'Pounds and ounces' },
  { value: 'metric', label: 'Kilograms' },
] as const;

/** The units weigh-ins are read and typed in: those of bottles and pumping until some are chosen. */
export function useWeighInUnits(): DisplayUnits {
  const { display_units, weigh_in_units } = useServices();
  const volume_units = useChoice(display_units);
  return useChoice(weigh_in_units) || volume_units;
}

/**
 * Chooses the units of weigh-ins on this device: one choice, whether made with the weigh-in or in
 * the settings. `onChange` hears of it only if they differ.
 */
export function WeighInUnitsChoice({ onChange }: { onChange?: () => void }) {
  const { weigh_in_units } = useServices();
  const units = useWeighInUnits();
  return (
    <ChoiceRow
      label="Units for weigh-ins"
      choices={UNITS}
      value={units}
      onChoose={(chosen) => {
        void weigh_in_units.choose(chosen);
        if (chosen !== units) onChange?.();
      }}
    />
  );
}
