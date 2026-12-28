import type { Baby } from '@didsheeat/shared';
import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { BabyGate } from '@/babies';
import { clockText, dayName, dayOf, dayRange } from '@/days';
import { dayDiapersText } from '@/diapers';
import { EntryRow } from '@/entries';
import { dayTotalsText } from '@/feedings';
import { dayPumpingsText } from '@/pumpings';
import { useChoice, useServices } from '@/services';
import { useWeighInUnits } from '@/weigh-ins';
import { Button, ButtonRow, LoadProblem, Page, Paragraph, useLoaded, useNow } from '@/ui';
import {
  describeEntry,
  EditDayEntry,
  newestFirst,
  type DayEntry,
  type DayLists,
} from './day-entries';

export function DayScreen() {
  return (
    <BabyGate>{(baby, switcher) => <Day key={baby.id} baby={baby} switcher={switcher} />}</BabyGate>
  );
}

function Day({ baby, switcher }: { baby: Baby; switcher: ReactNode }) {
  const { api, device } = useServices();
  const today = dayOf(useNow(60_000), device.utcOffsetMinsAt);
  // Left unchosen while it is today, so that it moves on at midnight.
  const [chosen_day, setChosenDay] = useState<number>();
  const [editing, setEditing] = useState<DayEntry>();
  const day = chosen_day ?? today;

  const load = useCallback(async (): Promise<DayLists> => {
    const range = dayRange(day, device.utcOffsetMinsAt);
    const baby_range = { baby_id: baby.id, ...range };
    const [feedings, diapers, pumpings, weigh_ins] = await Promise.all([
      api.getFeedings(baby_range),
      api.getDiapers(baby_range),
      api.getPumpings(range),
      api.getWeighIns(baby_range),
    ]);
    return { feedings, diapers, pumpings, weigh_ins };
  }, [api, baby.id, day, device]);
  const { loaded, problem, reload } = useLoaded(load);

  if (editing) {
    const goBack = () => {
      setEditing(undefined);
      void reload();
    };
    return <EditDayEntry editing={editing} onDone={goBack} />;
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
      {!loaded && !problem && <Paragraph>Loading…</Paragraph>}
      {loaded && <DayList lists={loaded} onChoose={setEditing} />}
    </Page>
  );
}

/** What the day adds up to, and each entry of it. */
function DayList({
  lists,
  onChoose,
}: {
  lists: DayLists;
  onChoose: (day_entry: DayEntry) => void;
}) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const weigh_in_units = useWeighInUnits();
  const { feedings, diapers, pumpings } = lists;
  return (
    <>
      <View>
        <Paragraph>{dayTotalsText(feedings, units)}</Paragraph>
        <Paragraph>{dayDiapersText(diapers)}</Paragraph>
        {pumpings.length > 0 && <Paragraph>{dayPumpingsText(pumpings, units)}</Paragraph>}
      </View>
      <View>
        {newestFirst(lists).map((day_entry) => (
          <EntryRow
            // An id is only known to be the only one among entries of its kind.
            key={`${day_entry.kind} ${day_entry.entry.id}`}
            when={clockText(day_entry.entry.occurred_at_ms, device.utcOffsetMinsAt)}
            words={describeEntry(day_entry, day_entry.kind === 'weigh_in' ? weigh_in_units : units)}
            note={day_entry.entry.note}
            onPress={() => onChoose(day_entry)}
          />
        ))}
      </View>
    </>
  );
}
