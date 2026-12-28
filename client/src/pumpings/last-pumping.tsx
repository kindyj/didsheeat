import type { Pumping } from '@didsheeat/shared';
import { StyleSheet, View } from 'react-native';

import { agoText, SummaryLine } from '@/entries';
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
  const units = useChoice(useServices().display_units);
  const volumes_ml = measuredVolumes(pumping);
  const is_measured = volumes_ml.length > 0;
  const amount = is_measured ? sumText(volumes_ml, units) : 'Not measured';
  return (
    <>
      <SummaryLine
        label="Pumping"
        words={`${amount}, ${agoText(pumping.occurred_at_ms, now_ms)}`}
      />
      <SummaryLine words={`${dayPumpingsText(todays, units)} today`} />
      {!is_measured && (
        <View style={styles.measure}>
          <Button label="Add the amounts" tone="plain" onPress={() => onMeasure(pumping)} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({ measure: { marginTop: 6 } });
