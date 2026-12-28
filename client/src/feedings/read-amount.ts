import { readVolume, UNIT_NAMES, volumeNumber, type DisplayUnits } from '@/units';
import { ShownError } from '@/ui';

/** The amount typed, in millilitres. `wanted` says which, such as `the amount`. */
export function readAmount(typed: string, units: DisplayUnits, wanted: string): number {
  const volume_ml = readVolume(typed, units);
  if (volume_ml !== undefined) return volume_ml;
  throw new ShownError(amountProblem(units, wanted));
}

/** What to say of an amount that was typed and cannot be read. */
export function amountProblem(units: DisplayUnits, wanted: string): string {
  const most = volumeNumber(units === 'us' ? 1981 : 2000, units);
  return `Enter ${wanted} in ${UNIT_NAMES[units]}, up to ${most}.`;
}
