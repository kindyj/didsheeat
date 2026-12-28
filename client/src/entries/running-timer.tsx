import { LONGEST_DURATION_SECS } from '@didsheeat/shared';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { clockText } from '@/days';
import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button, ButtonRow, Problem, useNow, useSend } from '@/ui';
import { EarlierEnd } from './earlier-end';
import { stopwatchText } from './entry-words';

interface RunningTimerProps {
  timer: { started_at_ms: number; updated_at_ms: number };
  /** What is under way, such as `Pumping`. */
  words: string;
  tone: 'lamp' | 'dusk';
  stop_label: string;
  /** Stops it on the server and shows what came of it. */
  stop: (stopped_at_ms: number) => Promise<void>;
  /**
   * A change to what is under way, which therefore goes on. With one, the buttons are big and have
   * a row of their own. Without one, the stop is beside the time.
   */
  change?: { label: string; send: () => Promise<void> };
  /** A button at the end of that row that has nothing to do with the timer. */
  beside?: ReactNode;
}

/** A stop the server does not have yet, for as long as nothing else happens to the timer. */
interface UnsentStop {
  /** When stop was first pressed. */
  stopped_at_ms: number;
  timer_updated_at_ms: number;
}

/** Something under way: how long so far, and its end or a change to it. Its time leads to an earlier end. */
export function RunningTimer(props: RunningTimerProps) {
  const { timer, words, tone, stop_label, stop, change, beside } = props;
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
  const has_unsent_stop = unsent_stop_ms !== undefined && !is_sending;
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
  }

  const title = `${words}, since ${clockText(started_at_ms, device.utcOffsetMinsAt)}`;
  const time_words = is_too_long ? 'When did it end?' : stopwatchText(started_at_ms, shown_ms);
  const stop_button = !is_too_long && (
    <Button
      label={has_unsent_stop ? 'Send the stop again' : stop_label}
      tone={tone}
      size={change ? 'big' : 'normal'}
      is_disabled={is_sending}
      onPress={() => void sendStop()}
    />
  );
  return (
    <View style={styles.timer}>
      {/* Always there, so that the words are heard as they arrive, and in the way only then. */}
      <View style={!problem && styles.noRoom}>
        <Problem words={problem} />
      </View>
      {has_unsent_stop && <Button label="Keep it running" tone="plain" onPress={keepRunning} />}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          aria-label={
            is_too_long ? `${title}. ${time_words}` : `${title}, ${time_words}. It ended earlier`
          }
          disabled={is_sending}
          onPress={() => setIsEndingEarlier(true)}
          style={styles.time}
        >
          <Text style={[styles.title, { color: theme.quiet }]}>{title}</Text>
          <Text
            style={
              is_too_long
                ? [styles.question, { color: theme.link }]
                : [styles.stopwatch, { color: theme.text }]
            }
          >
            {time_words}
          </Text>
        </Pressable>
        {!change && stop_button && <View style={styles.stop}>{stop_button}</View>}
      </View>
      {change && (
        <ButtonRow>
          {stop_button}
          {!is_too_long && (
            <Button
              label={change.label}
              tone="plain"
              size="big"
              is_disabled={is_sending}
              onPress={() => void sendChange(change.send)}
            />
          )}
          {beside}
        </ButtonRow>
      )}
      <EarlierEnd
        is_open={is_ending_earlier}
        title={title}
        started_at_ms={started_at_ms}
        stop={stop}
        onClose={() => setIsEndingEarlier(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  timer: { gap: 4 },
  noRoom: { position: 'absolute' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  time: { flex: 1, minHeight: 50, justifyContent: 'center' },
  title: { fontSize: 15, lineHeight: 20 },
  stopwatch: { fontSize: 26, lineHeight: 30, fontWeight: '700', fontVariant: ['tabular-nums'] },
  question: { fontSize: 20, lineHeight: 30, fontWeight: '600' },
  stop: { width: 152 },
});
