import type { BreastTimer, BreastTimerWrite } from '@didsheeat/shared';
import type { ReactNode } from 'react';

import { OnePress, RunningTimer } from '@/entries';
import { useServices } from '@/services';
import { Button } from '@/ui';

interface BreastTimersProps {
  baby_id: string;
  /** Those running for this baby, on whichever device they were started, once they have been read. */
  timers: BreastTimer[] | undefined;
  /** Reads the household again. */
  onChanged: () => Promise<void>;
  /** The button at the end of the row, which stays whether or not a timer runs. */
  beside: ReactNode;
}

/** The timers running for a baby, or the two buttons that start one. */
export function BreastTimers({ timers, ...props }: BreastTimersProps) {
  // One may be running that has not been read, and starting another would not stop it.
  if (!timers) return <StartTimer {...props} is_disabled />;
  if (timers.length === 0) return <StartTimer {...props} />;
  const { onChanged, beside } = props;
  return timers.map((timer) => (
    <RunningBreastTimer
      key={timer.id}
      timer={timer}
      onChanged={onChanged}
      beside={timer === timers.at(-1) && beside}
    />
  ));
}

interface StartTimerProps extends Omit<BreastTimersProps, 'timers'> {
  is_disabled?: boolean;
}

function StartTimer({ baby_id, onChanged, beside, is_disabled = false }: StartTimerProps) {
  const { api, device } = useServices();

  function startedNow(side: BreastTimer['side']): BreastTimerWrite {
    const now_ms = device.nowMs();
    return {
      baby_id,
      side,
      started_at_ms: now_ms,
      utc_offset_mins: device.utcOffsetMinsAt(now_ms),
      updated_at_ms: now_ms,
    };
  }

  return (
    <OnePress<BreastTimerWrite>
      title="Start a breast feeding"
      again_label="Send the start again"
      beside={beside}
      save={async (id, timer) => {
        await api.saveBreastTimer(id, timer);
        await onChanged();
      }}
    >
      {(press, is_sending) => [
        <Button
          key="left"
          label="Left"
          size="big"
          is_disabled={is_disabled || is_sending}
          onPress={() => press(startedNow('left'))}
        />,
        <Button
          key="right"
          label="Right"
          tone="dusk"
          size="big"
          is_disabled={is_disabled || is_sending}
          onPress={() => press(startedNow('right'))}
        />,
      ]}
    </OnePress>
  );
}

interface RunningBreastTimerProps extends Pick<BreastTimersProps, 'onChanged' | 'beside'> {
  timer: BreastTimer;
}

function RunningBreastTimer({ timer, onChanged, beside }: RunningBreastTimerProps) {
  const { api, device } = useServices();
  const { id, baby_id, side, started_at_ms, utc_offset_mins, updated_at_ms } = timer;
  const other_side = side === 'left' ? 'right' : 'left';

  async function switchSide() {
    await api.saveBreastTimer(id, {
      ...{ baby_id, started_at_ms, utc_offset_mins },
      side: other_side,
      updated_at_ms: Math.max(device.nowMs(), updated_at_ms + 1),
    });
    await onChanged();
  }

  return (
    <RunningTimer
      timer={timer}
      words={`Feeding on the ${side} side`}
      tone={side === 'left' ? 'lamp' : 'dusk'}
      stop_label="Stop"
      stop={async (stopped_at_ms) => {
        await api.stopBreastTimer(id, stopped_at_ms);
        await onChanged();
      }}
      change={{ label: `Switch to ${other_side}`, send: switchSide }}
      beside={beside}
    />
  );
}
