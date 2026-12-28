import type { Baby } from '@didsheeat/shared';

import { BOYS } from './boys.ts';
import { GIRLS } from './girls.ts';

interface Weighed {
  sex: NonNullable<Baby['sex']>;
  /** 0 on the day of birth. */
  age_days: number;
  weight_grams: number;
}

/** What the weights of one day are spread like: https://www.cdc.gov/growthcharts/cdc-data-files.htm */
interface Spread {
  /** L, the power that makes the weights normally distributed. It is never 0 in these tables. */
  power: number;
  /** M, in kilograms. */
  median_kg: number;
  /** S, the coefficient of variation. */
  variation: number;
}

/** By age in days, the day of birth first. */
const SPREADS = { male: readTable(BOYS), female: readTable(GIRLS) };

function readTable(table: string): Spread[] {
  return table
    .trim()
    .split(/[,\n]/)
    .map((day) => {
      const [power = NaN, median_kg = NaN, variation = NaN] = day.split(' ').map(Number);
      return { power, median_kg, variation };
    });
}

/** How many standard deviations a weight is from the median, or null at an age not in the tables. */
export function weightZScore({ sex, age_days, weight_grams }: Weighed): number | null {
  const spread = SPREADS[sex][age_days];
  if (!spread) return null;
  const { power, median_kg, variation } = spread;
  return ((weight_grams / 1000 / median_kg) ** power - 1) / (power * variation);
}

/** The share of babies of this sex and age that weigh less, from 0 to 100, to a tenth. */
export function weightPercentile(weighed: Weighed): number | null {
  const z_score = weightZScore(weighed);
  return z_score === null ? null : Math.round(shareBelow(z_score) * 1000) / 10;
}

/**
 * The normal distribution, which JavaScript has no function for: formula 26.2.17 of Abramowitz and
 * Stegun, Handbook of Mathematical Functions, right to 7 decimals.
 */
function shareBelow(z_score: number): number {
  const distance = Math.abs(z_score);
  const t = 1 / (1 + 0.2316419 * distance);
  const series =
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const share_beyond = (Math.exp((-distance * distance) / 2) / Math.sqrt(2 * Math.PI)) * series;
  return z_score < 0 ? share_beyond : 1 - share_beyond;
}
