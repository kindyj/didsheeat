import type { Pumping } from '@didsheeat/shared';

import { durationText } from '@/entries';
import { ShownError } from '@/ui';
import {
  readNumber,
  readVolume,
  sumNumber,
  sumText,
  UNIT_NAMES,
  volumeNumber,
  volumeText,
  type DisplayUnits,
} from '@/units';

type SideVolumes = Pick<Pumping, 'left_volume_ml' | 'right_volume_ml'>;

/** What was measured, which may be one side, or neither when a timer has only just stopped. */
export function measuredVolumes({ left_volume_ml, right_volume_ml }: SideVolumes): number[] {
  return [left_volume_ml, right_volume_ml].filter((volume_ml) => volume_ml !== null);
}

/** Such as `Pumped 6 oz in 15 min: left 3 oz, right 3 oz, 2 oz frozen`. */
export function describePumping(pumping: Pumping, units: DisplayUnits): string {
  const { left_volume_ml, right_volume_ml, frozen_volume_ml } = pumping;
  const duration = durationText(pumping.duration_secs);
  const volumes_ml = measuredVolumes(pumping);
  if (volumes_ml.length === 0) return `Pumped for ${duration}, not measured`;

  const details = [
    left_volume_ml !== null && `left ${volumeText(left_volume_ml, units)}`,
    right_volume_ml !== null && `right ${volumeText(right_volume_ml, units)}`,
    frozen_volume_ml !== null &&
      (frozen_volume_ml === sum(volumes_ml)
        ? 'all frozen'
        : `${volumeText(frozen_volume_ml, units)} frozen`),
  ].filter(Boolean);
  return `Pumped ${sumText(volumes_ml, units)} in ${duration}: ${details.join(', ')}`;
}

/** Such as `3 pumpings, 14.5 oz`. */
export function dayPumpingsText(pumpings: Pumping[], units: DisplayUnits): string {
  if (pumpings.length === 0) return 'No pumpings';
  const measured = pumpings.filter((pumping) => measuredVolumes(pumping).length > 0);
  const unmeasured_count = pumpings.length - measured.length;
  return [
    `${pumpings.length} ${pumpings.length === 1 ? 'pumping' : 'pumpings'}`,
    measured.length > 0 && sumText(measured.flatMap(measuredVolumes), units),
    unmeasured_count > 0 &&
      (measured.length > 0 ? `${unmeasured_count} not measured` : 'not measured'),
  ]
    .filter(Boolean)
    .join(', ');
}

/** The frozen amount as a form shows it. All of it is shown as what the two sides add up to. */
export function frozenNumber(frozen_ml: number, sides_ml: number[], units: DisplayUnits): string {
  return frozen_ml === sum(sides_ml) ? sumNumber(sides_ml, units) : volumeNumber(frozen_ml, units);
}

/** The frozen amount typed, or null for none. Throws words for the caregiver when it cannot be. */
export function readFrozen(typed: string, sides_ml: number[], units: DisplayUnits): number | null {
  if (typed.trim() === '' || readNumber(typed) === 0) return null;
  const frozen_ml = readVolume(typed, units);
  if (frozen_ml === undefined) {
    throw new ShownError(`Enter how much was frozen in ${UNIT_NAMES[units]}, or leave it empty.`);
  }
  const pumped_ml = sum(sides_ml);
  // Each side was rounded to a millilitre, so all of it in ounces may come out one over.
  const is_all =
    typed.trim() === sumNumber(sides_ml, units) || (units === 'us' && frozen_ml === pumped_ml + 1);
  if (is_all) return pumped_ml;
  if (frozen_ml > pumped_ml) {
    throw new ShownError('The frozen amount is more than was pumped.');
  }
  return frozen_ml;
}

export function sum(volumes_ml: number[]): number {
  return volumes_ml.reduce((total_ml, volume_ml) => total_ml + volume_ml, 0);
}
