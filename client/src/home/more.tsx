import { StyleSheet, View } from 'react-native';

import { ScheduleLink } from '@/feedings';
import type { PumpingStart } from '@/pumpings';
import { useTheme } from '@/theme';
import { Button, Sheet, SheetLink, useNow } from '@/ui';
import type { HomeEntries } from './use-home-entries';

interface MoreProps {
  is_open: boolean;
  /** Nothing until it has been read. The links do not wait for it. */
  entries: HomeEntries | undefined;
  pumping_start: PumpingStart;
  onClose: () => void;
}

/** What home has no room for: the pumping form and timer, the schedule in words, and the links. */
export function More({ is_open, entries, pumping_start, onClose }: MoreProps) {
  const theme = useTheme();
  const now_ms = useNow(10_000);
  const row = [styles.row, { borderColor: theme.divider }];
  // One that runs is on the bar, and so is a start that did not get through.
  const can_start_pumping = entries?.pumping_timers.length === 0 && !pumping_start.has_unsent;

  function startPumping() {
    pumping_start.start();
    onClose();
  }

  return (
    <Sheet title="More" is_open={is_open} onClose={onClose}>
      <View style={[row, styles.pumping]}>
        <View style={styles.wide}>
          <SheetLink href="/log-pumping" label="Log a pumping" onPress={onClose} />
        </View>
        {can_start_pumping && (
          <Button
            label="Start a pumping timer"
            tone="plain"
            is_disabled={pumping_start.is_sending}
            onPress={startPumping}
          />
        )}
      </View>
      <View style={row}>
        <SheetLink
          href="/log-breast-feeding"
          label="Enter a finished breast feeding"
          onPress={onClose}
        />
      </View>
      <View style={row}>
        <SheetLink href="/log-weigh-in" label="Weigh-ins" onPress={onClose} />
      </View>
      <View style={row}>
        <SheetLink href="/stash" label="Frozen milk" onPress={onClose} />
      </View>
      <View style={row}>
        <ScheduleLink
          schedule={entries?.schedule}
          feedings={entries?.feedings ?? []}
          now_ms={now_ms}
          onPress={onClose}
        />
      </View>
      <View style={row}>
        <SheetLink href="/day" label="See the day" onPress={onClose} />
      </View>
      <View style={row}>
        <SheetLink href="/settings" label="Settings" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: 1 },
  pumping: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    paddingVertical: 5,
  },
  wide: { flexGrow: 1 },
});
