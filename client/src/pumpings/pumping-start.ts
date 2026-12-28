import type { PumpingTimerWrite } from '@didsheeat/shared';

import { useOnePress } from '@/entries';
import { useServices } from '@/services';

export type PumpingStart = ReturnType<typeof usePumpingStart>;

/**
 * Starts a pumping timer. It belongs to home and not to the button, which goes when More closes:
 * a start that did not get through has to outlast it.
 */
export function usePumpingStart(onChanged: () => Promise<void>) {
  const { api, device } = useServices();
  const one_press = useOnePress<PumpingTimerWrite>(async (id, timer) => {
    await api.savePumpingTimer(id, timer);
    await onChanged();
  });

  function start() {
    const now_ms = device.nowMs();
    one_press.press({
      started_at_ms: now_ms,
      utc_offset_mins: device.utcOffsetMinsAt(now_ms),
      updated_at_ms: now_ms,
    });
  }
  return { ...one_press, start };
}
