import { useEffect, useState } from 'react';

import { useServices } from '@/services';

/** The time by this device's clock, kept up to date to within `period_ms`. */
export function useNow(period_ms: number): number {
  const { device } = useServices();
  const [now_ms, setNowMs] = useState(device.nowMs);
  useEffect(() => {
    const update = () => setNowMs(device.nowMs());
    update();
    return device.every(period_ms, update);
  }, [device, period_ms]);
  return now_ms;
}
