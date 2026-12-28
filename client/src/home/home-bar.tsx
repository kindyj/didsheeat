import type { Pumping } from '@didsheeat/shared';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { LogDiaper } from '@/diapers';
import { BreastTimers } from '@/feedings';
import { PumpingTimers, type PumpingStart } from '@/pumpings';
import { useTheme } from '@/theme';
import { Button } from '@/ui';
import type { HomeEntries } from './use-home-entries';

interface HomeBarProps {
  baby_id: string;
  /** Nothing until it has been read. Bottle, the diapers and More do not wait for it. */
  entries: HomeEntries | undefined;
  pumping_start: PumpingStart;
  /** Reads the household again. */
  onChanged: () => Promise<void>;
  onMeasure: (pumping: Pumping) => void;
  onMore: () => void;
}

/** What is pressed, under a thumb: what is running first, then a button for each thing to log. */
export function HomeBar(props: HomeBarProps) {
  const { baby_id, entries, pumping_start, onChanged, onMeasure, onMore } = props;
  const router = useRouter();
  const theme = useTheme();
  const pumping_timers = entries?.pumping_timers ?? [];
  const has_pumping = pumping_timers.length > 0 || pumping_start.has_unsent;
  return (
    <>
      {has_pumping && (
        <View style={[styles.pumping, { borderColor: theme.divider }]}>
          <PumpingTimers
            timers={pumping_timers}
            pumping_start={pumping_start}
            onChanged={onChanged}
            onUnmeasured={onMeasure}
          />
        </View>
      )}
      <BreastTimers
        baby_id={baby_id}
        timers={entries?.breast_timers}
        onChanged={onChanged}
        beside={
          <Button
            label="Bottle"
            tone="plain"
            size="big"
            onPress={() => router.push('/log-bottle')}
          />
        }
      />
      <LogDiaper
        baby_id={baby_id}
        onChanged={onChanged}
        beside={<Button label="More" tone="link" size="medium" onPress={onMore} />}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pumping: { gap: 8, paddingBottom: 10, borderBottomWidth: 1 },
});
