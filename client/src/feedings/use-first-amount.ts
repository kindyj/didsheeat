import { useMemo } from 'react';

import { dayOf } from '@/days';
import { useServices } from '@/services';
import { useLoaded } from '@/ui';
import { nextBottleAt } from './next-bottle';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The baby's next bottle, for a form to start with. It is nothing until it has been read, and when
 * the baby has no schedule or has only just been fed. It is asked for until the server answers, and
 * then stays as it was, so that it does not change under a caregiver who is about to save.
 */
export function useFirstAmount(baby_id: string): number | undefined {
  const { api, device } = useServices();
  const load = useMemo(() => {
    let first: { volume_ml: number | undefined } | undefined;
    return async () => {
      if (first) return first;
      const now_ms = device.nowMs();
      // As far back as home looks for the last feeding.
      const range = { baby_id, from_ms: now_ms - 7 * DAY_MS, until_ms: now_ms + DAY_MS };
      const [schedules, feedings] = await Promise.all([
        api.getFeedingSchedules(),
        api.getFeedings(range),
      ]);
      const schedule = schedules.find((known) => known.baby_id === baby_id);
      const today = dayOf(now_ms, device.utcOffsetMinsAt);
      const volume_ml = schedule && nextBottleAt(schedule, feedings, now_ms, today);
      // None at all is not an amount a bottle is saved with.
      first ??= { volume_ml: volume_ml === 0 ? undefined : volume_ml };
      return first;
    };
  }, [api, baby_id, device]);
  return useLoaded(load).loaded?.volume_ml;
}
