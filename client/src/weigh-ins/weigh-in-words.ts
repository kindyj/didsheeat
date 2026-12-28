import type { WeighIn } from '@didsheeat/shared';

import { weightText, type DisplayUnits } from '@/units';

/** The weight, and whether the baby was clothed if anybody said. */
export function describeWeighIn(
  { weight_grams, is_clothed }: WeighIn,
  units: DisplayUnits,
): string {
  const weight = weightText(weight_grams, units);
  if (is_clothed === null) return weight;
  return `${weight}, ${is_clothed ? 'clothed' : 'unclothed'}`;
}
