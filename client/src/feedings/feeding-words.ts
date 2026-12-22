import type { Feeding } from '@didsheeat/shared';

import { totalVolumeText, volumeText, type DisplayUnits } from '@/units';

const MINUTES_PER_DAY = 24 * 60;

export const SIDE_NAMES = { left: 'Left side', right: 'Right side', both: 'Both sides' };

export const CONTENTS_NAMES = {
  breast_milk: 'breast milk',
  formula: 'formula',
  fortified_breast_milk: 'fortified breast milk',
};

export function agoText(at_ms: number, now_ms: number): string {
  const minutes = Math.floor((now_ms - at_ms) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < MINUTES_PER_DAY) return `${hoursAndMinutes(minutes)} ago`;
  const days = Math.floor(minutes / MINUTES_PER_DAY);
  const hours = Math.floor((minutes % MINUTES_PER_DAY) / 60);
  return `${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours} h` : ''} ago`;
}

/** What a running breast timer shows. */
export function stopwatchText(started_at_ms: number, now_ms: number): string {
  const seconds = Math.max(0, Math.floor((now_ms - started_at_ms) / 1000));
  const two = (part: number) => String(part).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours}:${two(minutes)}` : minutes}:${two(seconds % 60)}`;
}

export function durationText(duration_secs: number): string {
  const minutes = Math.round(duration_secs / 60);
  return minutes < 1 ? 'under a minute' : hoursAndMinutes(minutes);
}

/** The minutes typed, in seconds, or nothing when they are none or more than a day. */
export function readDuration(typed: string): number | undefined {
  const written = typed.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(written)) return undefined;
  const minutes = Number(written);
  return minutes > 0 && minutes <= MINUTES_PER_DAY ? Math.round(minutes * 60) : undefined;
}

export function describeFeeding(feeding: Feeding, units: DisplayUnits): string {
  if (feeding.method === 'breast') {
    return `${SIDE_NAMES[feeding.side]}, ${durationText(feeding.duration_secs)}`;
  }
  const from_freezer = feeding.is_from_freezer ? ', from the freezer' : '';
  const amount = volumeText(feeding.volume_ml, units);
  return `${amount} of ${CONTENTS_NAMES[feeding.contents]}${from_freezer}`;
}

export function dayTotals(feedings: Feeding[]) {
  return {
    feeding_count: feedings.length,
    volume_ml: feedings.reduce(
      (sum, feeding) => sum + (feeding.method === 'bottle' ? feeding.volume_ml : 0),
      0,
    ),
  };
}

/** Such as `5 feedings, 14.5 oz from bottles`. */
export function dayTotalsText(feedings: Feeding[], units: DisplayUnits): string {
  const { feeding_count, volume_ml } = dayTotals(feedings);
  if (feeding_count === 0) return 'No feedings';
  const count = `${feeding_count} ${feeding_count === 1 ? 'feeding' : 'feedings'}`;
  const bottle_count = feedings.filter(({ method }) => method === 'bottle').length;
  if (bottle_count === 0) return count;
  // The total of one bottle is written as the bottle itself is.
  const amount =
    bottle_count === 1 ? volumeText(volume_ml, units) : totalVolumeText(volume_ml, units);
  return `${count}, ${amount} from bottles`;
}

function hoursAndMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const left_over = minutes % 60;
  return [hours && `${hours} h`, left_over && `${left_over} min`].filter(Boolean).join(' ');
}
