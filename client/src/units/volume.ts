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

/**
 * The number alone, which is always read back as the same amount. One millilitre covers several
 * hundredths of an ounce, so the number shown is the one a caregiver would have typed: the nearest
 * tenth of an ounce if it stands for this amount, else the nearest quarter, else the hundredth.
 */
export function volumeNumber(volume_ml: number, units: DisplayUnits): string {
  if (units === 'metric') return String(volume_ml);
  const ounces = volume_ml / ML_PER_OZ;
  const likely_typed = [shortNumber(ounces, 1), String(Math.round(ounces * 4) / 4)];
  const typed = likely_typed.find((number) => readVolume(number, 'us') === volume_ml);
  return typed ?? shortNumber(ounces, 2);
}

export function volumeText(volume_ml: number, units: DisplayUnits): string {
  return `${volumeNumber(volume_ml, units)} ${UNIT_NAMES[units]}`;
}

/** For several amounts added up. Each is off by up to half a millilitre, so no hundredths. */
export function totalVolumeText(volume_ml: number, units: DisplayUnits): string {
  const total = units === 'metric' ? volume_ml : shortNumber(volume_ml / ML_PER_OZ, 1);
  return `${total} ${UNIT_NAMES[units]}`;
}

function shortNumber(amount: number, decimals: number): string {
  return String(Number(amount.toFixed(decimals)));
}
