import { ShownError } from '@/ui';
import {
  NO_WEIGHT,
  readDifference,
  readWeight,
  typedWeight,
  type DisplayUnits,
  type TypedReadings,
  type TypedWeight,
} from '@/units';

/** A weight as it stands in the form. What was typed the other way is kept, and is not read. */
export interface Weighing {
  way: 'direct' | 'subtractive';
  weight: TypedWeight;
  readings: TypedReadings;
}

const PROBLEMS = {
  direct: {
    us: 'Enter whole pounds, and ounces below 16, from 7.1 oz to 110 lb.',
    metric: 'Enter the weight in kg, from 0.2 to 50.',
  },
  subtractive: {
    us: 'Enter both weights in lb. The first must be more than the second, by 0.44 to 110.',
    metric: 'Enter both weights in kg. The first must be more than the second, by 0.2 to 50.',
  },
};

/** Only the baby's weight is stored, so a weigh-in to change starts with it, whichever way it was made. */
export function firstWeighing(weight_grams: number | undefined, units: DisplayUnits): Weighing {
  return {
    way: 'direct',
    weight: weight_grams === undefined ? NO_WEIGHT : typedWeight(weight_grams, units),
    readings: { together: '', alone: '' },
  };
}

/** The baby's weight in grams. Throws words for the caregiver when there is none. */
export function readWeighing({ way, weight, readings }: Weighing, units: DisplayUnits): number {
  const weight_grams =
    way === 'direct' ? readWeight(weight, units) : readDifference(readings, units);
  if (weight_grams === undefined) throw new ShownError(PROBLEMS[way][units]);
  return weight_grams;
}
