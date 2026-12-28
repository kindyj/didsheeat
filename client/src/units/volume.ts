import type { Household } from '@didsheeat/shared';

import { readNumber, shortNumber } from './numbers.ts';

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
  const amount = readNumber(typed);
  if (amount === undefined) return undefined;
  const volume_ml = Math.round(amount * (units === 'us' ? ML_PER_OZ : 1));
  return volume_ml > 0 && volume_ml <= LARGEST_VOLUME_ML ? volume_ml : undefined;
}

/** The same where none at all is an amount too. */
export function readVolumeOrZero(typed: string, units: DisplayUnits): number | undefined {
  return readNumber(typed) === 0 ? 0 : readVolume(typed, units);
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
  return `${totalVolumeNumber(volume_ml, units)} ${UNIT_NAMES[units]}`;
}

/**
 * For one amount given several times over. A bottle in ounces is stored to the millilitre, so eight
 * of 3 oz come to 24.08 oz: such a total is given to the nearest half ounce, and says so.
 */
export function aboutVolumeText(volume_ml: number, times: number, units: DisplayUnits): string {
  const total_ml = volume_ml * times;
  const is_exact = units === 'metric' || times === 1 || total_ml < ML_PER_OZ;
  if (is_exact) return volumeText(total_ml, units);
  return `about ${Math.round((total_ml / ML_PER_OZ) * 2) / 2} ${UNIT_NAMES[units]}`;
}

/** What amounts add up to. When only one is more than nothing, it is written as it was typed. */
export function sumNumber(volumes_ml: number[], units: DisplayUnits): string {
  const measured = volumes_ml.filter((volume_ml) => volume_ml > 0);
  const total_ml = measured.reduce((sum, volume_ml) => sum + volume_ml, 0);
  return measured.length === 1 ? volumeNumber(total_ml, units) : totalVolumeNumber(total_ml, units);
}

export function sumText(volumes_ml: number[], units: DisplayUnits): string {
  return `${sumNumber(volumes_ml, units)} ${UNIT_NAMES[units]}`;
}

function totalVolumeNumber(volume_ml: number, units: DisplayUnits): string {
  return units === 'metric' ? String(volume_ml) : shortNumber(volume_ml / ML_PER_OZ, 1);
}
