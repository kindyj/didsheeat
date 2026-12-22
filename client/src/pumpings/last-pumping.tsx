import type { Pumping } from '@didsheeat/shared';

import { clockText } from '@/days';
import { agoText, LastEntry } from '@/entries';
import { useChoice, useServices } from '@/services';
import { Button } from '@/ui';
import { sumText } from '@/units';
import { dayPumpingsText, measuredVolumes } from './pumping-words';

interface LastPumpingProps {
  pumping: Pumping;
  todays: Pumping[];
  now_ms: number;
  /** Asks for the amounts of one that nobody has measured. */
  onMeasure: (pumping: Pumping) => void;
}

export function LastPumping({ pumping, todays, now_ms, onMeasure }: LastPumpingProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const { occurred_at_ms } = pumping;
  const volumes_ml = measuredVolumes(pumping);
  const is_measured = volumes_ml.length > 0;
  const amount = is_measured ? sumText(volumes_ml, units) : 'Not measured';
  return (
    <>
      <LastEntry
        label={`Last pumping at ${clockText(occurred_at_ms, device.utcOffsetMinsAt)}`}
        words={`${amount}, ${agoText(occurred_at_ms, now_ms)}`}
        today={`${dayPumpingsText(todays, units)} today`}
      />
      {!is_measured && (
        <Button label="Add the amounts" tone="plain" onPress={() => onMeasure(pumping)} />
      )}
    </>
  );
}
