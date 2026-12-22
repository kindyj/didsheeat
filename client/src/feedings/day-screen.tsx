import type { Baby, Feeding } from '@didsheeat/shared';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BabyGate } from '@/babies';
import { clockText, dayName, dayOf, dayRange } from '@/days';
import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button, ButtonRow, LoadProblem, Page, Paragraph, useLoaded, useNow } from '@/ui';
import { EditFeeding } from './edit-feeding';
import { dayTotalsText, describeFeeding } from './feeding-words';

export function DayScreen() {
  return (
    <BabyGate>{(baby, switcher) => <Day key={baby.id} baby={baby} switcher={switcher} />}</BabyGate>
  );
}

function Day({ baby, switcher }: { baby: Baby; switcher: ReactNode }) {
  const { api, device, display_units } = useServices();
  const units = useChoice(display_units);
  const today = dayOf(useNow(60_000), device.utcOffsetMinsAt);
  // Left unchosen while it is today, so that it moves on at midnight.
  const [chosen_day, setChosenDay] = useState<number>();
  const [editing, setEditing] = useState<Feeding>();
  const day = chosen_day ?? today;

  const load = useCallback(
    () => api.getFeedings({ baby_id: baby.id, ...dayRange(day, device.utcOffsetMinsAt) }),
    [api, baby.id, day, device],
  );
  const { loaded: feedings, problem, reload } = useLoaded(load);

  if (editing) {
    const goBack = () => {
      setEditing(undefined);
      void reload();
    };
    return <EditFeeding feeding={editing} onDone={goBack} />;
  }
  return (
    <Page title={dayName(day, today)} has_home_link>
      {switcher}
      <ButtonRow>
        <Button label="Earlier day" tone="plain" onPress={() => setChosenDay(day - 1)} />
        {day < today && (
          <Button
            label="Later day"
            tone="plain"
            onPress={() => setChosenDay(day + 1 === today ? undefined : day + 1)}
          />
        )}
      </ButtonRow>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!feedings && !problem && <Paragraph>Loading…</Paragraph>}
      {feedings && <Paragraph>{dayTotalsText(feedings, units)}</Paragraph>}
      <View>
        {feedings &&
          [...feedings]
            .reverse()
            .map((feeding) => (
              <FeedingRow key={feeding.id} feeding={feeding} onPress={() => setEditing(feeding)} />
            ))}
      </View>
    </Page>
  );
}

function FeedingRow({ feeding, onPress }: { feeding: Feeding; onPress: () => void }) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, { borderColor: theme.line }]}
    >
      <Text style={[styles.time, { color: theme.text }]}>
        {clockText(feeding.occurred_at_ms, device.utcOffsetMinsAt)}
      </Text>
      <View style={styles.words}>
        <Text style={[styles.what, { color: theme.text }]}>{describeFeeding(feeding, units)}</Text>
        {feeding.note && <Text style={[styles.note, { color: theme.quiet }]}>{feeding.note}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16, minHeight: 64, paddingVertical: 14, borderTopWidth: 1 },
  time: { width: 84, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  words: { flex: 1, gap: 2 },
  what: { fontSize: 18, lineHeight: 24 },
  note: { fontSize: 16, lineHeight: 22 },
});
