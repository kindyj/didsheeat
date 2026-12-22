import { LONGEST_DURATION_SECS } from '@didsheeat/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { clockText, readPastWhen, whenAt, WhenField } from '@/days';
import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button, ButtonRow, Problem, ShownError, useNow, useSend } from '@/ui';
import { stopwatchText } from './entry-words';

interface RunningTimerProps {
  timer: { started_at_ms: number; updated_at_ms: number };
  /** What is under way, such as `Pumping`. */
  words: string;
  tone: 'lamp' | 'dusk';
  stop_label: string;
  /** Stops it on the server and shows what came of it. */
  stop: (stopped_at_ms: number) => Promise<void>;
  /** A change to what is under way, which therefore goes on. */
  change?: { label: string; send: () => Promise<void> };
}

/** A stop the server does not have yet, for as long as nothing else happens to the timer. */
interface UnsentStop {
  /** When stop was first pressed. */
  stopped_at_ms: number;
  timer_updated_at_ms: number;
}

/** Something under way: how long so far, and its end, an earlier end or a change to it. */
export function RunningTimer({ timer, words, tone, stop_label, stop, change }: RunningTimerProps) {
  const { device } = useServices();
  const theme = useTheme();
  const now_ms = useNow(1000);
  const { is_sending, problem, send, forgetProblem } = useSend();
  const [is_ending_earlier, setIsEndingEarlier] = useState(false);
  const [unsent_stop, setUnsentStop] = useState<UnsentStop>();

  const { started_at_ms, updated_at_ms } = timer;
  // Another caregiver's change shows that it went on, as this one's does.
  const unsent_stop_ms =
    unsent_stop?.timer_updated_at_ms === updated_at_ms ? unsent_stop.stopped_at_ms : undefined;
  const shown_ms = unsent_stop_ms ?? now_ms;
  const is_too_long = shown_ms - started_at_ms > LONGEST_DURATION_SECS * 1000;

  const sendChange = (sendIt: () => Promise<void>) =>
    send(async () => {
      setUnsentStop(undefined);
      await sendIt();
    });

  const sendStop = () =>
    send(async () => {
      const stopped_at_ms = unsent_stop_ms ?? device.nowMs();
      setUnsentStop({ stopped_at_ms, timer_updated_at_ms: updated_at_ms });
      await stop(stopped_at_ms);
    });

  function keepRunning() {
    forgetProblem();
    setUnsentStop(undefined);
    setIsEndingEarlier(false);
  }

  const started_at = clockText(started_at_ms, device.utcOffsetMinsAt);
  return (
    <View style={[styles.timer, { backgroundColor: theme.raised, borderColor: theme[tone] }]}>
      <Text style={[styles.words, { color: theme.text }]}>{`${words}, since ${started_at}`}</Text>
      {!is_too_long && (
        <Text style={[styles.stopwatch, { color: theme.text }]}>
          {stopwatchText(started_at_ms, shown_ms)}
        </Text>
      )}
      {is_too_long || is_ending_earlier ? (
        <EarlierEnd started_at_ms={started_at_ms} stop={stop} />
      ) : (
        <>
          <Problem words={problem} />
          <Button
            label={unsent_stop_ms !== undefined && !is_sending ? 'Send the stop again' : stop_label}
            tone={tone}
            is_big
            is_disabled={is_sending}
            onPress={() => void sendStop()}
          />
          <ButtonRow>
            {change && (
              <Button
                label={change.label}
                tone="plain"
                is_disabled={is_sending}
                onPress={() => void sendChange(change.send)}
              />
            )}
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
function EarlierEnd({
  started_at_ms,
  stop,
}: Pick<RunningTimerProps, 'stop'> & { started_at_ms: number }) {
  const { device } = useServices();
  const theme = useTheme();
  const { is_sending, problem, send } = useSend();
  const [when, setWhen] = useState(() => whenAt(started_at_ms, device.utcOffsetMinsAt));

  const save = () =>
    send(async () => {
      const stopped_at_ms = readPastWhen(when, device);
      if (stopped_at_ms <= started_at_ms) throw new ShownError('Choose a time after it started.');
      await stop(stopped_at_ms);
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
