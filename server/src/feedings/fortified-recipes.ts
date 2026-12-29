import {
  DEFAULT_FORTIFIED_RECIPE,
  fortifiedRecipeSchema,
  type FortifiedRecipe,
  type FortifiedRecipeWrite,
} from '@didsheeat/shared';

import type { Database } from '../ports/index.ts';

/** The household's recipe for fortified breast milk, or the default until it sets one. */
export function readFortifiedRecipe(database: Database, household_id: string): FortifiedRecipe {
  const row = database.get('SELECT * FROM fortified_recipes WHERE household_id = ?', household_id);
  return row ? fortifiedRecipeSchema.parse(row) : DEFAULT_FORTIFIED_RECIPE;
}

/** Sets the recipe unless a change as new is there, and returns what is kept. */
export function saveFortifiedRecipe(
  database: Database,
  household_id: string,
  { milk_volume_ml, formula_scoops, updated_at_ms }: FortifiedRecipeWrite,
): FortifiedRecipe {
  return database.transaction(() => {
    database.run(
      `INSERT INTO fortified_recipes (household_id, milk_volume_ml, formula_scoops, updated_at_ms)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (household_id) DO UPDATE SET
         milk_volume_ml = excluded.milk_volume_ml,
         formula_scoops = excluded.formula_scoops,
         updated_at_ms = excluded.updated_at_ms
       WHERE excluded.updated_at_ms > fortified_recipes.updated_at_ms`,
      ...[household_id, milk_volume_ml, formula_scoops, updated_at_ms],
    );
    return readFortifiedRecipe(database, household_id);
  });
}
