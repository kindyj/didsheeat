import { feedingAmountOn } from '@didsheeat/shared';
import { useMemo } from 'react';

import { dayOf } from '@/days';
import { useServices } from '@/services';
import { useLoaded } from '@/ui';

/**
 * The baby's feeding amount today, for a form to start with. It is nothing until it has been read,
 * and when the baby has no schedule. It is asked for until the server answers, and then stays as it
 * was, so that it does not change under a caregiver who is about to save.
 */
export function useFirstAmount(baby_id: string): number | undefined {
  const { api, device } = useServices();
  const load = useMemo(() => {
    let first: { volume_ml: number | undefined } | undefined;
    return async () => {
      if (first) return first;
      const schedules = await api.getFeedingSchedules();
      const schedule = schedules.find((known) => known.baby_id === baby_id);
      const today = dayOf(device.nowMs(), device.utcOffsetMinsAt);
      first ??= { volume_ml: schedule && feedingAmountOn(schedule, today) };
      return first;
    };
  }, [api, baby_id, device]);
  return useLoaded(load).loaded?.volume_ml;
}
