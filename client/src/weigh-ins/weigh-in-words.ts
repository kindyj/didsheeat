import type { WeighIn } from '@didsheeat/shared';

import { weightText, type DisplayUnits } from '@/units';

/** The weight, whether the baby was clothed if anybody said, and its percentile if it has one. */
export function describeWeighIn(
  { weight_grams, is_clothed, weight_percentile, is_age_corrected }: WeighIn,
  units: DisplayUnits,
): string {
  const weight = weightText(weight_grams, units);
  const clothes = is_clothed === null ? '' : is_clothed ? ', clothed' : ', unclothed';
  if (weight_percentile === null) return `${weight}${clothes}`;
  const age = is_age_corrected ? 'corrected age' : 'this age';
  return `${weight}${clothes}. ${percentileName(weight_percentile)} percentile for weight at ${age} (WHO)`;
}

function percentileName(percentile: number): string {
  if (percentile < 1) return 'Below the 1st';
  if (percentile > 99) return 'Above the 99th';
  const whole = Math.round(percentile);
  const is_teen = whole >= 11 && whole <= 13;
  const ending = is_teen ? 'th' : (['th', 'st', 'nd', 'rd'][whole % 10] ?? 'th');
  return `${whole}${ending}`;
}
