import { LONGEST_DURATION_SECS, type BreastTimer } from '@didsheeat/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { UnreachableError } from '@/api';
import { clockText, readPastWhen, whenAt, WhenField } from '@/days';
import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button, ButtonRow, Problem, ShownError, useNow, useSend } from '@/ui';
import { stopwatchText } from './feeding-words';

interface RunningTimerProps {
  timer: BreastTimer;
  /** Reads the household again. */
  onChanged: () => Promise<void>;
}

/** A breast feeding under way: how long so far, and its other side, its end or an earlier end. */
export function RunningTimer({ timer, onChanged }: RunningTimerProps) {
  const { api, device } = useServices();
  const theme = useTheme();
  const now_ms = useNow(1000);
  const { is_sending, problem, send } = useSend();
  const [is_ending_earlier, setIsEndingEarlier] = useState(false);
  // When stop was pressed, until the server has it.
  const [unsent_stop_ms, setUnsentStopMs] = useState<number>();

  const { id, side, started_at_ms } = timer;
  const other_side = side === 'left' ? 'right' : 'left';
  const is_too_long = now_ms - started_at_ms > LONGEST_DURATION_SECS * 1000;

  const switchSide = () =>
    send(async () => {
      const { baby_id, utc_offset_mins } = timer;
      const updated_at_ms = Math.max(device.nowMs(), timer.updated_at_ms + 1);
      await api.saveBreastTimer(id, {
        ...{ baby_id, started_at_ms, utc_offset_mins, updated_at_ms },
        side: other_side,
      });
      await onChanged();
    });

  const stop = () =>
    send(async () => {
      const stopped_at_ms = unsent_stop_ms ?? device.nowMs();
      setUnsentStopMs(stopped_at_ms);
      try {
        await api.stopBreastTimer(id, stopped_at_ms);
      } catch (error) {
        // An end the server refused is not one to send again.
        if (!(error instanceof UnreachableError)) setUnsentStopMs(undefined);
        throw error;
      }
      await onChanged();
    });

  const started_at = clockText(started_at_ms, device.utcOffsetMinsAt);
  return (
    <View
      style={[
        styles.timer,
        { backgroundColor: theme.raised, borderColor: side === 'left' ? theme.lamp : theme.dusk },
      ]}
    >
      <Text style={[styles.words, { color: theme.text }]}>
        {`Feeding on the ${side} side, since ${started_at}`}
      </Text>
      {!is_too_long && (
        <Text style={[styles.stopwatch, { color: theme.text }]}>
          {stopwatchText(started_at_ms, unsent_stop_ms ?? now_ms)}
        </Text>
      )}
      {is_too_long || is_ending_earlier ? (
        <EarlierEnd timer={timer} onChanged={onChanged} />
      ) : (
        <>
          <Problem words={problem} />
          <Button
            label={unsent_stop_ms !== undefined && problem ? 'Send the stop again' : 'Stop'}
            tone={side === 'left' ? 'lamp' : 'dusk'}
            is_big
            is_disabled={is_sending}
            onPress={() => void stop()}
          />
          <ButtonRow>
            <Button
              label={`Switch to ${other_side}`}
              tone="plain"
              is_disabled={is_sending}
              onPress={() => void switchSide()}
            />
            <Button
              label="It ended earlier"
              tone="plain"
              is_disabled={is_sending}
              onPress={() => setIsEndingEarlier(true)}
            />
          </ButtonRow>
        </>
      )}
      {is_ending_earlier && !is_too_long && (
        <Button label="Keep it running" tone="plain" onPress={() => setIsEndingEarlier(false)} />
      )}
    </View>
  );
}

/** For a timer nobody stopped. It starts out at the start, so that an end has to be chosen. */
function EarlierEnd({ timer, onChanged }: RunningTimerProps) {
  const { api, device } = useServices();
  const theme = useTheme();
  const { is_sending, problem, send } = useSend();
  const { id, started_at_ms } = timer;
  const [when, setWhen] = useState(() => whenAt(started_at_ms, device.utcOffsetMinsAt));

  const save = () =>
    send(async () => {
      const stopped_at_ms = readPastWhen(when, device);
      if (stopped_at_ms <= started_at_ms) throw new ShownError('Choose a time after it started.');
      await api.stopBreastTimer(id, stopped_at_ms);
      await onChanged();
    });

  return (
    <>
      <Text style={[styles.words, { color: theme.text }]}>When did it end?</Text>
      <WhenField label="Time it ended" when={when} onChange={setWhen} />
      <Problem words={problem} />
      <Button label="Save the end" is_disabled={is_sending} onPress={() => void save()} />
    </>
  );
}

const styles = StyleSheet.create({
  timer: { gap: 10, borderWidth: 2, borderRadius: 24, padding: 16 },
  words: { fontSize: 18, lineHeight: 25 },
  stopwatch: { fontSize: 56, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
