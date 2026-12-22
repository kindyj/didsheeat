import { LONGEST_DURATION_SECS, type BreastTimer } from '@didsheeat/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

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

/** A stop the server does not have yet, for as long as nothing else happens to the timer. */
interface UnsentStop {
  /** When stop was first pressed. */
  stopped_at_ms: number;
  timer_updated_at_ms: number;
}

/** A breast feeding under way: how long so far, and its other side, its end or an earlier end. */
export function RunningTimer({ timer, onChanged }: RunningTimerProps) {
  const { api, device } = useServices();
  const theme = useTheme();
  const now_ms = useNow(1000);
  const { is_sending, problem, send, forgetProblem } = useSend();
  const [is_ending_earlier, setIsEndingEarlier] = useState(false);
  const [unsent_stop, setUnsentStop] = useState<UnsentStop>();

  const { id, side, started_at_ms, updated_at_ms } = timer;
  // Another caregiver's change shows that the feeding went on, as this one's does.
  const unsent_stop_ms =
    unsent_stop?.timer_updated_at_ms === updated_at_ms ? unsent_stop.stopped_at_ms : undefined;
  const shown_ms = unsent_stop_ms ?? now_ms;
  const other_side = side === 'left' ? 'right' : 'left';
  const is_too_long = shown_ms - started_at_ms > LONGEST_DURATION_SECS * 1000;

  const switchSide = () =>
    send(async () => {
      setUnsentStop(undefined);
      const { baby_id, utc_offset_mins } = timer;
      await api.saveBreastTimer(id, {
        ...{ baby_id, started_at_ms, utc_offset_mins },
        side: other_side,
        updated_at_ms: Math.max(device.nowMs(), updated_at_ms + 1),
      });
      await onChanged();
    });

  const stop = () =>
    send(async () => {
      const stopped_at_ms = unsent_stop_ms ?? device.nowMs();
      setUnsentStop({ stopped_at_ms, timer_updated_at_ms: updated_at_ms });
      await api.stopBreastTimer(id, stopped_at_ms);
      await onChanged();
    });

  function keepRunning() {
    forgetProblem();
    setUnsentStop(undefined);
    setIsEndingEarlier(false);
  }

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
          {stopwatchText(started_at_ms, shown_ms)}
        </Text>
      )}
      {is_too_long || is_ending_earlier ? (
        <EarlierEnd timer={timer} onChanged={onChanged} />
      ) : (
        <>
          <Problem words={problem} />
          <Button
            label={unsent_stop_ms !== undefined && !is_sending ? 'Send the stop again' : 'Stop'}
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
      {!is_too_long && !is_sending && (is_ending_earlier || unsent_stop_ms !== undefined) && (
        <Button label="Keep it running" tone="plain" onPress={keepRunning} />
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
