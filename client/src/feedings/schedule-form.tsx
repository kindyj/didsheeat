import type { FeedingSchedule } from '@didsheeat/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { dayOf } from '@/days';
import { changedWords, nextChangeMs } from '@/entries';
import { useChoice, useServices } from '@/services';
import { useTheme } from '@/theme';
import {
  BarPage,
  Button,
  PressShield,
  Problem,
  QuietText,
  ShownError,
  useNow,
  useSend,
} from '@/ui';
import { clashWords, draftOf, readDraft, type ScheduleDraft } from './schedule-draft';
import { ScheduleSentence } from './schedule-sentence';
import { ScheduleSheet } from './schedule-sheet';
import {
  dailySentence,
  dayText,
  nextText,
  risingSentence,
  stateSentence,
  type SchedulePart,
} from './sentence-words';

/** Longer than between the two presses of a double press. */
const SAVED_SHOWN_MS = 700;

interface ScheduleFormProps {
  baby: { id: string; name: string };
  /** The schedule to change. Without one the baby gets its first. */
  schedule: FeedingSchedule | undefined;
  /** What stands above the sentence. */
  top: ReactNode;
  onSaved: () => void;
}

/** The schedule as a sentence. Its parts are changed in sheets, and nothing is sent until Save. */
export function ScheduleForm({ baby, schedule, top, onSaved }: ScheduleFormProps) {
  const { api, device, display_units } = useServices();
  const units = useChoice(display_units);
  const theme = useTheme();
  const now_ms = useNow(10_000);
  const { is_sending, problem, send, forgetProblem } = useSend();
  // The screen reads again while it is open. What is being changed is what was there at first.
  const [original] = useState(schedule);
  const [draft, setDraft] = useState(() =>
    draftOf(original, device.nowMs(), device.utcOffsetMinsAt),
  );
  // The part stays while its sheet fades out.
  const [opened, setOpened] = useState<{ part: SchedulePart; number: number; is_open: boolean }>();
  const [is_saved, setIsSaved] = useState(false);

  // Home has the buttons that log a diaper where Save is here. A second quick press must not get
  // to them, so Save stands there as Saved until it has passed.
  useEffect(() => {
    if (!is_saved) return;
    const stop = device.every(SAVED_SHOWN_MS, () => {
      stop();
      onSaved();
    });
    return stop;
  }, [device, is_saved, onSaved]);

  // What is changed while a save is under way would not be in it.
  const is_saving = is_sending || is_saved;
  const openSheet = (part: SchedulePart) =>
    setOpened((last) => ({ part, number: (last?.number ?? 0) + 1, is_open: true }));
  const closeSheet = () => setOpened((last) => last && { ...last, is_open: false });
  const changeDraft = (change: Partial<ScheduleDraft>) => {
    setDraft((last) => ({ ...last, ...change }));
    forgetProblem();
  };

  const submit = () =>
    send(async () => {
      const settled = readDraft(draft);
      const updated_at_ms = nextChangeMs(device.nowMs(), original);
      const kept = await api.saveFeedingSchedule(baby.id, {
        ...settled,
        utc_offset_mins: device.utcOffsetMinsAt(settled.set_at_ms),
        updated_at_ms,
      });
      if (kept.updated_at_ms !== updated_at_ms) {
        throw new ShownError(changedWords('feeding schedule'));
      }
      setIsSaved(true);
    });

  const bar = (
    <>
      <Problem words={clashWords(draft) ?? problem} />
      <Button
        label={is_saved ? 'Saved' : 'Save schedule'}
        is_disabled={is_saving}
        onPress={() => void submit()}
      />
    </>
  );
  const next = nextText(
    draft,
    units,
    device.utcOffsetMinsAt,
    dayOf(now_ms, device.utcOffsetMinsAt),
  );
  return (
    <>
      <BarPage bar={bar}>
        <View style={styles.page}>
          {top}
          <View style={styles.part}>
            <ScheduleSentence
              sentence={dailySentence(draft, baby.name, units)}
              is_disabled={is_saving}
              onPress={openSheet}
            />
            <QuietText>{dayText(draft, units)}</QuietText>
          </View>
          <View style={[styles.line, { backgroundColor: theme.divider }]} />
          <View style={styles.part}>
            <ScheduleSentence
              sentence={risingSentence(draft, units)}
              is_disabled={is_saving}
              onPress={openSheet}
            />
            {next && <QuietText>{next}</QuietText>}
            <ScheduleSentence
              sentence={stateSentence(draft, units, device.utcOffsetMinsAt)}
              is_disabled={is_saving}
              onPress={openSheet}
            />
          </View>
          <QuietText>
            On home, “Next feeding” is a whole bottle. “If fed now” is less soon after a feeding,
            and more after a long gap.
          </QuietText>
        </View>
      </BarPage>
      {/* Under the button that closed the sheet may be Save, or another part. */}
      {opened?.is_open === false && <PressShield key={`shield ${opened.number}`} />}
      {opened && (
        <ScheduleSheet
          key={opened.number}
          part={opened.part}
          draft={draft}
          is_open={opened.is_open}
          onChange={changeDraft}
          onClose={closeSheet}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  page: { gap: 14, paddingBottom: 10 },
  part: { gap: 8 },
  line: { height: 1 },
});
