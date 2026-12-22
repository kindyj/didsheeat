import type { Pumping, PumpingTimer, PumpingTimerWrite } from '@didsheeat/shared';

import { OnePress, RunningTimer } from '@/entries';
import { useServices } from '@/services';
import { Button } from '@/ui';
import { measuredVolumes } from './pumping-words';

interface PumpingTimersProps {
  /** Those running in the household, on whichever device they were started. */
  timers: PumpingTimer[];
  /** Reads the household again. */
  onChanged: () => Promise<void>;
  /** Given the pumping a stop has written, while nobody has said how much it was. */
  onUnmeasured: (pumping: Pumping) => void;
}

/** The pumping timers running in the household, or the button that starts one. */
export function PumpingTimers({ timers, onChanged, onUnmeasured }: PumpingTimersProps) {
  const { api } = useServices();
  if (timers.length === 0) return <StartTimer onChanged={onChanged} />;

  async function stop(id: string, stopped_at_ms: number) {
    const kept = await api.stopPumpingTimer(id, stopped_at_ms);
    // Another caregiver may have stopped it first, and measured or deleted it since.
    if (!kept.is_deleted && measuredVolumes(kept).length === 0) onUnmeasured(kept);
    await onChanged();
  }

  return timers.map((timer) => (
    <RunningTimer
      key={timer.id}
      timer={timer}
      words="Pumping"
      tone="lamp"
      stop_label="Stop pumping"
      stop={(stopped_at_ms) => stop(timer.id, stopped_at_ms)}
    />
  ));
}

function StartTimer({ onChanged }: Pick<PumpingTimersProps, 'onChanged'>) {
  const { api, device } = useServices();

  function startedNow(): PumpingTimerWrite {
    const now_ms = device.nowMs();
    return {
      started_at_ms: now_ms,
      utc_offset_mins: device.utcOffsetMinsAt(now_ms),
      updated_at_ms: now_ms,
    };
  }

  return (
    <OnePress<PumpingTimerWrite>
      again_label="Send the start again"
      save={async (id, timer) => {
        await api.savePumpingTimer(id, timer);
        await onChanged();
      }}
    >
      {(press, is_sending) => (
        <Button
          label="Start pumping"
          tone="plain"
          is_big
          is_disabled={is_sending}
          onPress={() => press(startedNow())}
        />
      )}
    </OnePress>
  );
}
