import type { Household } from '@didsheeat/shared';

/** The units a caregiver reads and types. What is stored is always whole millilitres. */
export type DisplayUnits = Household['display_units'];

const ML_PER_OZ = 29.5735295625;
const LARGEST_VOLUME_ML = 2000;

export const UNIT_NAMES: Record<DisplayUnits, string> = { metric: 'ml', us: 'oz' };

export function readDisplayUnits(text: string): DisplayUnits | undefined {
  return text === 'metric' || text === 'us' ? text : undefined;
}

/** The amount typed, in millilitres, or nothing when it is not one the server takes. */
export function readVolume(typed: string, units: DisplayUnits): number | undefined {
  const written = typed.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(written)) return undefined;
  const volume_ml = Math.round(Number(written) * (units === 'us' ? ML_PER_OZ : 1));
  return volume_ml > 0 && volume_ml <= LARGEST_VOLUME_ML ? volume_ml : undefined;
}

/** The number alone, in as few digits as are read back as the same amount. */
export function volumeNumber(volume_ml: number, units: DisplayUnits): string {
  if (units === 'metric') return String(volume_ml);
  const ounces = volume_ml / ML_PER_OZ;
  const to_a_tenth = shortNumber(ounces, 1);
  return readVolume(to_a_tenth, 'us') === volume_ml ? to_a_tenth : shortNumber(ounces, 2);
}

export function volumeText(volume_ml: number, units: DisplayUnits): string {
  return `${volumeNumber(volume_ml, units)} ${UNIT_NAMES[units]}`;
}

/** For amounts added up, which nobody typed. */
export function totalVolumeText(volume_ml: number, units: DisplayUnits): string {
  const total = units === 'metric' ? volume_ml : shortNumber(volume_ml / ML_PER_OZ, 1);
  return `${total} ${UNIT_NAMES[units]}`;
}

function shortNumber(amount: number, decimals: number): string {
  return String(Number(amount.toFixed(decimals)));
}
