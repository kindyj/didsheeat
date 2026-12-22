import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fluidOuncesFromMl, poundsAndOuncesFromGrams } from './index.ts';

const WEIGHTS = [
  { weight_grams: 0, pounds: 0, ounces: 0 },
  { weight_grams: 200, pounds: 0, ounces: 7.1 },
  { weight_grams: 454, pounds: 1, ounces: 0 },
  { weight_grams: 3402, pounds: 7, ounces: 8 },
  { weight_grams: 4200, pounds: 9, ounces: 4.2 },
  // 7 lb 15.98 oz, which rounds up to the next pound and not to 16 ounces.
  { weight_grams: 3628, pounds: 8, ounces: 0 },
];
for (const { weight_grams, pounds, ounces } of WEIGHTS) {
  test(`${weight_grams} g is ${pounds} lb ${ounces} oz`, () => {
    assert.deepEqual(poundsAndOuncesFromGrams(weight_grams), { pounds, ounces });
  });
}

const VOLUMES = [
  { volume_ml: 0, fluid_ounces: 0 },
  { volume_ml: 30, fluid_ounces: 1 },
  { volume_ml: 100, fluid_ounces: 3.4 },
  { volume_ml: 118, fluid_ounces: 4 },
  { volume_ml: 2000, fluid_ounces: 67.6 },
];
for (const { volume_ml, fluid_ounces } of VOLUMES) {
  test(`${volume_ml} ml is ${fluid_ounces} fl oz`, () => {
    assert.equal(fluidOuncesFromMl(volume_ml), fluid_ounces);
  });
}
