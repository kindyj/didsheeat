import { z } from 'zod';

import { instantMsSchema, volumeMlSchema } from './entries.ts';

export const MOST_FORMULA_SCOOPS = 20;

const recipe = {
  milk_volume_ml: volumeMlSchema,
  formula_scoops: z.int().positive().max(MOST_FORMULA_SCOOPS),
};

/** `PUT /api/fortified-recipe`: how much formula the household adds to how much breast milk. */
export const fortifiedRecipeWriteSchema = z.object({
  ...recipe,
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
});

/** `GET /api/fortified-recipe`, and what a `PUT` answers. */
export const fortifiedRecipeSchema = z.object({
  ...recipe,
  /** Null while nobody in the household has set it, when it is the default. */
  updated_at_ms: instantMsSchema.nullable(),
});

export type FortifiedRecipeWrite = z.infer<typeof fortifiedRecipeWriteSchema>;
export type FortifiedRecipe = z.infer<typeof fortifiedRecipeSchema>;

/** 3 US fluid ounces of breast milk with 2 scoops of formula. */
export const DEFAULT_FORTIFIED_RECIPE: FortifiedRecipe = {
  milk_volume_ml: 89,
  formula_scoops: 2,
  updated_at_ms: null,
};

/**
 * The scoops in a bottle of fortified breast milk, to a tenth. Formula is not counted as volume, so
 * all of the bottle's `volume_ml` is breast milk.
 */
export function formulaScoopsIn(
  volume_ml: number,
  { milk_volume_ml, formula_scoops }: Pick<FortifiedRecipe, 'milk_volume_ml' | 'formula_scoops'>,
): number {
  return Math.round((volume_ml / milk_volume_ml) * formula_scoops * 10) / 10;
}
