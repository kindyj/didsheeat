import type { Device } from '@/device';
import { ShownError } from '@/ui';
import { readWhen, type When } from './when';

/** The instant chosen for something that has happened. Throws words for the caregiver otherwise. */
export function readPastWhen(when: When, device: Device): number {
  const at_ms = readWhen(when, device.utcOffsetMinsAt);
  if (at_ms === undefined) {
    throw new ShownError('Write the time with am or pm, such as 3:10 pm, or as 15:10.');
  }
  if (at_ms > device.nowMs()) throw new ShownError('That time has not come yet.');
  return at_ms;
}
