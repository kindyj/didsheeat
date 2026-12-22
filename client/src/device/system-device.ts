import { uuid } from 'expo';

import type { Device } from './device';

export const systemDevice: Device = {
  nowMs: () => Date.now(),
  // `getTimezoneOffset` has the other sign. Taking it from 0 keeps UTC from being -0.
  utcOffsetMinsAt: (at_ms) => 0 - Math.round(new Date(at_ms).getTimezoneOffset()),
  every(period_ms, tick) {
    const interval = setInterval(tick, period_ms);
    return () => clearInterval(interval);
  },
  makeId: () => uuid.v4(),
};
