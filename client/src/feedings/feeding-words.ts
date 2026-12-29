import { formulaScoopsIn, type Feeding } from '@didsheeat/shared';

import { durationText } from '@/entries';
import { sumText, volumeText, type DisplayUnits } from '@/units';

export const SIDE_NAMES = { left: 'Left side', right: 'Right side', both: 'Both sides' };

export const CONTENTS_NAMES = {
  breast_milk: 'breast milk',
  formula: 'formula',
  fortified_breast_milk: 'fortified breast milk',
};

export function describeFeeding(feeding: Feeding, units: DisplayUnits): string {
  if (feeding.method === 'breast') {
    return `${SIDE_NAMES[feeding.side]}, ${durationText(feeding.duration_secs)}`;
  }
  const from_freezer = feeding.is_from_freezer ? ', from the freezer' : '';
  const amount = volumeText(feeding.volume_ml, units);
  return `${amount} of ${CONTENTS_NAMES[feeding.contents]}${scoopsWords(feeding)}${from_freezer}`;
}

/** Such as ` with 2 scoops of formula`, or nothing for a bottle without a recipe. */
function scoopsWords(feeding: Extract<Feeding, { method: 'bottle' }>): string {
  const { volume_ml, recipe_milk_volume_ml, recipe_formula_scoops } = feeding;
  if (recipe_milk_volume_ml === null || recipe_formula_scoops === null) return '';
  const recipe = { milk_volume_ml: recipe_milk_volume_ml, formula_scoops: recipe_formula_scoops };
  const scoops = formulaScoopsIn(volume_ml, recipe);
  return ` with ${scoops} ${scoops === 1 ? 'scoop' : 'scoops'} of formula`;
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
  if (feedings.length === 0) return 'No feedings';
  const count = `${feedings.length} ${feedings.length === 1 ? 'feeding' : 'feedings'}`;
  const bottles = feedings.filter((feeding) => feeding.method === 'bottle');
  if (bottles.length === 0) return count;
  const volumes_ml = bottles.map(({ volume_ml }) => volume_ml);
  return `${count}, ${sumText(volumes_ml, units)} from bottles`;
}
