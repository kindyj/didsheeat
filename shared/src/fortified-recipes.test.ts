import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEFAULT_FORTIFIED_RECIPE,
  formulaScoopsIn,
  fortifiedRecipeSchema,
  fortifiedRecipeWriteSchema,
} from './index.ts';

const RECIPE = {
  milk_volume_ml: 89,
  formula_scoops: 2,
  updated_at_ms: Date.UTC(2026, 0, 1),
};

test('a recipe is an amount of breast milk and a whole number of scoops', () => {
  for (const changed of [
    {},
    { milk_volume_ml: 1 },
    { milk_volume_ml: 2000 },
    { formula_scoops: 20 },
  ]) {
    const recipe = { ...RECIPE, ...changed };
    assert.deepEqual(fortifiedRecipeWriteSchema.parse(recipe), recipe);
  }
  for (const wrong of [
    { milk_volume_ml: 0 },
    { milk_volume_ml: 2001 },
    { milk_volume_ml: 88.7 },
    { formula_scoops: 0 },
    { formula_scoops: 21 },
    { formula_scoops: 1.5 },
    { updated_at_ms: 1 },
    { updated_at_ms: null },
  ]) {
    const { success } = fortifiedRecipeWriteSchema.safeParse({ ...RECIPE, ...wrong });
    assert.equal(success, false, JSON.stringify(wrong));
  }
});

test('the default is 3 oz of breast milk with 2 scoops, set by nobody', () => {
  assert.deepEqual(fortifiedRecipeSchema.parse(DEFAULT_FORTIFIED_RECIPE), {
    milk_volume_ml: Math.round(3 * 29.5735295625),
    formula_scoops: 2,
    updated_at_ms: null,
  });
});

test('a bottle has the scoops of its share of the recipe, to a tenth', () => {
  assert.equal(formulaScoopsIn(89, RECIPE), 2);
  assert.equal(formulaScoopsIn(90, RECIPE), 2);
  assert.equal(formulaScoopsIn(118, RECIPE), 2.7);
  assert.equal(formulaScoopsIn(50, { milk_volume_ml: 100, formula_scoops: 3 }), 1.5);
});
