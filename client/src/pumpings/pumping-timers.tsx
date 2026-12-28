import type { Pumping, PumpingTimer } from '@didsheeat/shared';

import { RunningTimer, UnsentPress } from '@/entries';
import { useServices } from '@/services';
import type { PumpingStart } from './pumping-start';
import { measuredVolumes } from './pumping-words';

interface PumpingTimersProps {
  /** Those running in the household, on whichever device they were started. */
  timers: PumpingTimer[];
  pumping_start: PumpingStart;
  /** Reads the household again. */
  onChanged: () => Promise<void>;
  /** Given the pumping a stop has written, while nobody has said how much it was. */
  onUnmeasured: (pumping: Pumping) => void;
}

/** The pumping timers running in the household, and a start that did not get through. */
export function PumpingTimers(props: PumpingTimersProps) {
  const { timers, pumping_start, onChanged, onUnmeasured } = props;
  const { api } = useServices();

  async function stop(id: string, stopped_at_ms: number) {
    const kept = await api.stopPumpingTimer(id, stopped_at_ms);
    // Another caregiver may have stopped it first, and measured or deleted it since.
    if (!kept.is_deleted && measuredVolumes(kept).length === 0) onUnmeasured(kept);
    await onChanged();
  }

  return (
    <>
      <UnsentPress one_press={pumping_start} again_label="Send the start again" />
      {timers.map((timer) => (
        <RunningTimer
          key={timer.id}
          timer={timer}
          words="Pumping"
          tone="lamp"
          stop_label="Stop pumping"
          stop={(stopped_at_ms) => stop(timer.id, stopped_at_ms)}
        />
      ))}
    </>
  );
}
