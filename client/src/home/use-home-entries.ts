import type {
  BreastTimer,
  Diaper,
  Feeding,
  FeedingSchedule,
  Pumping,
  PumpingTimer,
} from '@didsheeat/shared';
import { useCallback } from 'react';

import { useServices } from '@/services';
import { useLoaded } from '@/ui';

const DAY_MS = 24 * 60 * 60 * 1000;

/** What home reads: a baby's last days, and the pumpings of the household. Each the earliest first. */
export interface HomeEntries {
  feedings: Feeding[];
  /** Those running for this baby. */
  breast_timers: BreastTimer[];
  schedule: FeedingSchedule | undefined;
  diapers: Diaper[];
  pumpings: Pumping[];
  pumping_timers: PumpingTimer[];
}

export function useHomeEntries(baby_id: string) {
  const { api, device } = useServices();
  const load = useCallback(async (): Promise<HomeEntries> => {
    const now_ms = device.nowMs();
    // Another device's clock may be ahead, by as much as the server allows.
    const range = { from_ms: now_ms - 7 * DAY_MS, until_ms: now_ms + DAY_MS };
    const baby_range = { baby_id, ...range };
    const [feedings, breast_timers, schedules, diapers, pumpings, pumping_timers] =
      await Promise.all([
        api.getFeedings(baby_range),
        api.getBreastTimers(),
        // The day is shown without the amounts rather than not at all.
        api.getFeedingSchedules().catch(() => []),
        api.getDiapers(baby_range),
        api.getPumpings(range),
        api.getPumpingTimers(),
      ]);
    const isTheBabys = (about: { baby_id: string }) => about.baby_id === baby_id;
    return {
      feedings,
      breast_timers: breast_timers.filter(isTheBabys),
      schedule: schedules.find(isTheBabys),
      diapers,
      pumpings,
      pumping_timers,
    };
  }, [api, baby_id, device]);
  return useLoaded(load);
}
