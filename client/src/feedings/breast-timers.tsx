import type { BreastTimer, BreastTimerWrite } from '@didsheeat/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button, ButtonRow, Problem, useSend } from '@/ui';
import { RunningTimer } from './running-timer';

interface BreastTimersProps {
  baby_id: string;
  /** Those running for this baby, on whichever device they were started. */
  timers: BreastTimer[];
  /** Reads the household again. */
  onChanged: () => Promise<void>;
}

/** The timers running for a baby, or the two buttons that start one. */
export function BreastTimers({ baby_id, timers, onChanged }: BreastTimersProps) {
  if (timers.length === 0) return <StartTimer baby_id={baby_id} onChanged={onChanged} />;
  return timers.map((timer) => <RunningTimer key={timer.id} timer={timer} onChanged={onChanged} />);
}

function StartTimer({ baby_id, onChanged }: Omit<BreastTimersProps, 'timers'>) {
  const { api, device } = useServices();
  const theme = useTheme();
  const { is_sending, problem, send } = useSend();
  // As it was pressed, id and all, until the server has it.
  const [unsent, setUnsent] = useState<BreastTimerWrite & { id: string }>();

  const sendStart = ({ id, ...timer }: BreastTimerWrite & { id: string }) =>
    send(async () => {
      await api.saveBreastTimer(id, timer);
      setUnsent(undefined);
      await onChanged();
    });

  function start(side: BreastTimer['side']) {
    const now_ms = device.nowMs();
    const timer = {
      id: device.makeId(),
      baby_id,
      side,
      started_at_ms: now_ms,
      utc_offset_mins: device.utcOffsetMinsAt(now_ms),
      updated_at_ms: now_ms,
    };
    setUnsent(timer);
    void sendStart(timer);
  }

  return (
    <View style={styles.start}>
      <Text style={[styles.title, { color: theme.text }]}>Start a breast feeding</Text>
      {unsent && !is_sending ? (
        <>
          <Problem words={problem} />
          <ButtonRow>
            <Button label="Send the start again" onPress={() => void sendStart(unsent)} />
            <Button label="Cancel" tone="plain" onPress={() => setUnsent(undefined)} />
          </ButtonRow>
        </>
      ) : (
        <ButtonRow>
          <Button label="Left" is_big is_disabled={is_sending} onPress={() => start('left')} />
          <Button
            label="Right"
            tone="dusk"
            is_big
            is_disabled={is_sending}
            onPress={() => start('right')}
          />
        </ButtonRow>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  start: { gap: 10 },
  title: { fontSize: 17 },
});
