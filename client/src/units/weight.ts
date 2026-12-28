import { weighInWriteSchema } from '@didsheeat/shared';

import { readNumber, shortNumber } from './numbers.ts';
import type { DisplayUnits } from './volume.ts';

const GRAMS_PER_OZ = 28.349523125;
const GRAMS_PER_UNIT = { us: 16 * GRAMS_PER_OZ, metric: 1000 };
const HUNDREDTHS_PER_POUND = 16 * 100;

/** A weight as it stands in the fields of a form. Metric units use the last one, US units the others. */
export interface TypedWeight {
  pounds: string;
  ounces: string;
  kilograms: string;
}

export const NO_WEIGHT: TypedWeight = { pounds: '', ounces: '', kilograms: '' };

/**
 * What a scale showed with somebody holding the baby on it, and with the same person alone, as they
 * stand in a form: in kilograms, or in pounds with a decimal.
 */
export interface TypedReadings {
  together: string;
  alone: string;
}

/** The weight typed, in grams, or nothing when it is not one the server takes. */
export function readWeight(typed: TypedWeight, units: DisplayUnits): number | undefined {
  const grams = units === 'us' ? readPoundsAndOunces(typed) : readKilograms(typed);
  return weighInWriteSchema.shape.weight_grams.safeParse(grams).data;
}

/**
 * The baby's weight in grams by two readings, or nothing when they do not leave one the server
 * takes. It is rounded once: two rounded readings can be a gram out.
 */
export function readDifference(readings: TypedReadings, units: DisplayUnits): number | undefined {
  const together = readNumber(readings.together);
  const alone = readNumber(readings.alone);
  if (together === undefined || !alone) return undefined;
  const grams = Math.round((together - alone) * GRAMS_PER_UNIT[units]);
  return weighInWriteSchema.shape.weight_grams.safeParse(grams).data;
}

/**
 * What a caregiver would have typed, which is always read back as the same weight. One gram covers
 * several hundredths of an ounce, so the ounces are the nearest tenth if it stands for this weight,
 * else the nearest quarter, else the hundredth.
 */
export function typedWeight(weight_grams: number, units: DisplayUnits): TypedWeight {
  if (units === 'metric') return { ...NO_WEIGHT, kilograms: shortNumber(weight_grams / 1000, 3) };
  const ounces = weight_grams / GRAMS_PER_OZ;
  const likely_typed = [Math.round(ounces * 10) * 10, Math.round(ounces * 4) * 25];
  // Rounded before it is split into pounds, so that the ounces never read 16.
  const hundredths =
    likely_typed.find((amount) => gramsOf(amount / 100) === weight_grams) ??
    Math.round(ounces * 100);
  return {
    ...NO_WEIGHT,
    pounds: String(Math.floor(hundredths / HUNDREDTHS_PER_POUND)),
    ounces: String((hundredths % HUNDREDTHS_PER_POUND) / 100),
  };
}

export function weightText(weight_grams: number, units: DisplayUnits): string {
  const { pounds, ounces, kilograms } = typedWeight(weight_grams, units);
  if (units === 'metric') return `${kilograms} kg`;
  return pounds === '0' ? `${ounces} oz` : `${pounds} lb ${ounces} oz`;
}

function readKilograms({ kilograms }: TypedWeight): number | undefined {
  const amount = readNumber(kilograms);
  return amount === undefined ? undefined : Math.round(amount * 1000);
}

/** Either may be left empty, but not both. */
function readPoundsAndOunces({ pounds, ounces }: TypedWeight): number | undefined {
  if (pounds.trim() === '' && ounces.trim() === '') return undefined;
  const whole_pounds = readNumber(pounds.trim() || '0');
  const more_ounces = readNumber(ounces.trim() || '0');
  if (whole_pounds === undefined || !Number.isInteger(whole_pounds)) return undefined;
  if (more_ounces === undefined || more_ounces >= 16) return undefined;
  return gramsOf(whole_pounds * 16 + more_ounces);
}

function gramsOf(ounces: number): number {
  return Math.round(ounces * GRAMS_PER_OZ);
}
