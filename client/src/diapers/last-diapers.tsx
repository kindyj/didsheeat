import type { Diaper } from '@didsheeat/shared';
import { StyleSheet, Text, View } from 'react-native';

import { clockText, dayOf, weekdayName, type OffsetAt } from '@/days';
import { agoText, elapsedText } from '@/entries';
import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { hasWetFlag, lastDirty, lastWet } from './wet-flag';

const DAY_MS = 24 * 60 * 60 * 1000;

interface LastDiapersProps {
  /** The baby's diapers of the last days, the earliest first. */
  diapers: Diaper[];
  now_ms: number;
}

/** The last wet diaper, and the wet flag in its place once that is too long ago. */
export function LastWet({ diapers, now_ms }: LastDiapersProps) {
  const wet = lastWet(diapers);
  return (
    <View style={styles.wet}>
      {hasWetFlag(diapers, now_ms) ? (
        <WetFlag last_wet={wet} now_ms={now_ms} />
      ) : (
        <LastOne label="Last wet" diaper={wet} now_ms={now_ms} min_height={52} />
      )}
    </View>
  );
}

export function LastDirty({ diapers, now_ms }: LastDiapersProps) {
  return (
    <View style={styles.dirty}>
      <LastOne label="Last dirty" diaper={lastDirty(diapers)} now_ms={now_ms} min_height={40} />
    </View>
  );
}

interface LastOneProps {
  label: string;
  diaper: Diaper | undefined;
  now_ms: number;
  min_height: number;
}

function LastOne({ label, diaper, now_ms, min_height }: LastOneProps) {
  const { device } = useServices();
  const theme = useTheme();
  return (
    <View style={[styles.row, { minHeight: min_height }]}>
      <Text style={[styles.label, { color: theme.quiet }]}>{label}</Text>
      <Text style={[diaper ? styles.ago : styles.none, { color: theme.text }]}>
        {diaper ? agoText(diaper.occurred_at_ms, now_ms) : 'None in the last 7 days'}
      </Text>
      {diaper && (
        <Text style={[styles.when, { color: theme.quiet }]}>
          {clockOrWeekday(diaper, now_ms, device.utcOffsetMinsAt)}
        </Text>
      )}
    </View>
  );
}

/** States what was recorded, and gives no advice. The mark and the words say it without the colour. */
function WetFlag({ last_wet, now_ms }: { last_wet: Diaper | undefined; now_ms: number }) {
  const { device } = useServices();
  const theme = useTheme();
  const words = last_wet
    ? `No wet diaper for ${elapsedText(now_ms - last_wet.occurred_at_ms)}`
    : 'No wet diaper in the last 7 days';
  return (
    <View style={[styles.row, styles.flag, { backgroundColor: theme.danger }]}>
      <View aria-hidden style={[styles.mark, { backgroundColor: theme.on_fill }]}>
        <Text style={[styles.markText, { color: theme.danger }]}>!</Text>
      </View>
      <View style={styles.flagWords}>
        <Text style={[styles.flagText, { color: theme.on_fill }]}>{words}</Text>
        {last_wet && (
          <Text style={[styles.when, { color: theme.on_fill }]}>
            {`last ${isOverADayAgo(last_wet, now_ms) ? 'on' : 'at'} ${clockOrWeekday(last_wet, now_ms, device.utcOffsetMinsAt)}`}
          </Text>
        )}
      </View>
    </View>
  );
}

function isOverADayAgo({ occurred_at_ms }: Diaper, now_ms: number): boolean {
  return now_ms - occurred_at_ms >= DAY_MS;
}

/** The time of day says nothing of a diaper from days ago, and its weekday does. */
function clockOrWeekday(diaper: Diaper, now_ms: number, offsetAt: OffsetAt): string {
  return isOverADayAgo(diaper, now_ms)
    ? weekdayName(dayOf(diaper.occurred_at_ms, offsetAt))
    : clockText(diaper.occurred_at_ms, offsetAt);
}

const styles = StyleSheet.create({
  wet: { marginTop: 8 },
  dirty: { marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { width: 76, fontSize: 16, lineHeight: 24 },
  ago: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  none: { flex: 1, fontSize: 17, lineHeight: 24 },
  when: { fontSize: 15, lineHeight: 20 },
  // Wider than the rest by its own padding, so that nothing moves when it comes.
  flag: { minHeight: 52, marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 12 },
  mark: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  markText: { fontSize: 20, lineHeight: 28, fontWeight: '700' },
  flagWords: { flex: 1 },
  flagText: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
});
